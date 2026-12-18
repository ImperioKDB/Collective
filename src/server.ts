import { createServer, type IncomingMessage } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { probe } from './probes.ts'
import { PortfolioBridge } from './portfolio/bridge.ts'

const BODY_LIMIT = 32 * 1024
async function readAction(req: IncomingMessage, size: number): Promise<unknown> {
  const chunks: Buffer[] = []
  let count = 0
  const timer=setTimeout(()=>req.destroy(),5000)
  try {
    for await (const chunk of req) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      count += bytes.length
      if (count > size || count > BODY_LIMIT) throw Error('Invalid body')
      chunks.push(bytes)
    }
    if (count !== size) throw Error('Incomplete body')
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } finally { clearTimeout(timer) }
}

export async function start(ttl=30*60_000){
  const dist=fileURLToPath(new URL('../dist/',import.meta.url))
  const files=new Map<string,[string,Buffer]>([['/',['text/html; charset=utf-8',readFileSync(join(dist,'index.html'))]]])
  for(const file of readdirSync(join(dist,'assets'))){
    if(/\.(js|css)$/.test(file))files.set('/assets/'+file,[file.endsWith('.js')?'text/javascript':'text/css',readFileSync(join(dist,'assets',file))])
  }
  const token=()=>randomBytes(32).toString('hex')
  let bootstrap=token(),session='',csrf='',origin='',expires=0,running=false
  let bridge: PortfolioBridge | undefined
  let expiry: ReturnType<typeof setTimeout> | undefined
  const deadline=Date.now()+120_000
  const end = () => {
    session='';csrf='';bootstrap=''
    if(expiry)clearTimeout(expiry)
    bridge?.close()
  }
  const server=createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    function json(code:number,value:unknown={}){if(!res.destroyed&&!res.writableEnded){res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(value))}}
    if('http://'+req.headers.host!==origin||req.headers.origin&&req.headers.origin!==origin)return json(403)
    const path=req.url??''
    const file=files.get(path)
    if(file&&req.method==='GET'){res.writeHead(200,{'Content-Type':file[0]});res.end(file[1]);return}
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['transfer-encoding'])return json(403)
    const length=Number(req.headers['content-length']??0)
    if(!Number.isSafeInteger(length)||length<0)return json(400)
    const action=path==='/portfolio/action'
    if(!action&&length!==0)return json(403)
    const cookie='collective_'+origin.split(':').pop()
    if(path==='/session'&&bootstrap&&Date.now()<deadline&&req.headers['x-launch']===bootstrap){
      bootstrap='';session=token();csrf=token();expires=Date.now()+ttl
      expiry=setTimeout(end,Math.max(0,ttl));expiry.unref()
      res.setHeader('Set-Cookie',cookie+'='+session+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+Math.floor(ttl/1000))
      return json(200,{csrf,expiresAt:expires})
    }
    const authorized=()=>!!session&&Date.now()<expires&&!!req.headers.cookie?.split(/;\s*/).includes(cookie+'='+session)&&req.headers['x-csrf']===csrf
    if(!authorized())return json(403)
    if(path==='/end'){end();res.setHeader('Set-Cookie',cookie+'=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return json(200)}
    if(path!=='/check'&&path!=='/portfolio'&&!action)return json(404)
    if(action&&(length<1||length>BODY_LIMIT||req.headers['content-type']!=='application/json')){
      res.setHeader('Connection','close')
      return json(length>BODY_LIMIT?413:400,{ok:false,message:'Invalid workspace request.'})
    }
    if(running)return json(409,{ok:false,message:'Another local request is in progress.'})
    running=true
    try{
      if(path==='/check'){
        const result=await probe()
        if(!authorized())return json(403)
        return json(200,result)
      }
      let payload:unknown
      if(action){
        try{payload=await readAction(req,length)}catch{return json(400,{ok:false,message:'Invalid workspace request.'})}
      }
      if(!authorized())return json(403)
      bridge??=new PortfolioBridge()
      const reply=await bridge.request(action?'action':'view',payload)
      if(!authorized())return json(403)
      return json(reply.ok?200:reply.status,reply)
    }catch{json(500,{ok:false,message:'Local request unavailable. Retry or restart Collective.'})}
    finally{running=false}
  })
  server.once('close',end)
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
  const address=server.address()
  if(!address||typeof address==='string')throw Error('loopback unavailable')
  origin='http://127.0.0.1:'+address.port
  return {server,origin,url:origin+'/#'+bootstrap}
}
if(import.meta.main){
  const {url,server}=await start()
  for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>{server.close();server.closeAllConnections()})
  console.log('Open once within two minutes. Keep this link private. Ctrl+C stops Collective.\n'+url)
}
