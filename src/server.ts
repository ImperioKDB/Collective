import { createServer, type IncomingMessage } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { probe } from './probes.ts'
import { PortfolioBridge } from './portfolio/bridge.ts'
import { HandoffBroker } from './handoff/broker.ts'
import type { FixtureProfile } from './repository/intelligence.ts'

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

// The profile is available only to trusted in-process qualification callers.
// Normal CLI launch and every browser/MCP request use the standard profile.
export async function start(ttl=30*60_000, profile:FixtureProfile='standard', qualificationAdapter?:Pick<PortfolioBridge,'request'|'close'>){
  if(profile!=='standard'&&profile!=='scale-2000')throw Error('invalid fixture profile')
  const dist=fileURLToPath(new URL('../dist/',import.meta.url))
  const files=new Map<string,[string,Buffer]>([['/',['text/html; charset=utf-8',readFileSync(join(dist,'index.html'))]]])
  for(const file of readdirSync(join(dist,'assets'))){
    if(/\.(js|css)$/.test(file))files.set('/assets/'+file,[file.endsWith('.js')?'text/javascript':'text/css',readFileSync(join(dist,'assets',file))])
  }
  const token=()=>randomBytes(32).toString('hex')
  let bootstrap=token(),session='',csrf='',origin='',expires=0,running=false
  // Trusted pilot driver may inject its own generated fixture service. No request can select it.
  if(qualificationAdapter&&profile!=='standard')throw Error('pilot adapter requires standard fixtures')
  let bridge: Pick<PortfolioBridge,'request'|'close'> | undefined=qualificationAdapter
  let expiry: ReturnType<typeof setTimeout> | undefined
  const handoff=new HandoffBroker(input=>{
    bridge??=new PortfolioBridge(profile)
    return bridge.request('observe',input)
  })
  const deadline=Date.now()+120_000
  const end = () => {
    session='';csrf='';bootstrap=''
    if(expiry)clearTimeout(expiry)
    handoff.close()
    bridge?.close()
  }
  const server=createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    const audited=['/handoff/preview','/handoff/export','/handoff/grant','/handoff/revoke','/handoff/read'].find(route=>req.url===route)
    function json(code:number,value:unknown={}){
      if(!res.destroyed&&!res.writableEnded){
        if(audited)console.error('handoff '+audited.slice('/handoff/'.length)+': HTTP '+code)
        res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(value))
      }
    }
    if('http://'+req.headers.host!==origin||req.headers.origin&&req.headers.origin!==origin)return json(403)
    const path=req.url??''
    const file=files.get(path)
    if(file&&req.method==='GET'){res.writeHead(200,{'Content-Type':file[0]});res.end(file[1]);return}
    // MCP remains stdio-only. This is a narrow, grant-authenticated broker
    // on the existing loopback listener, not a network MCP transport.
    const scopedRead=path==='/handoff/read'
    if(req.method!=='POST'||req.headers['transfer-encoding']||
      (scopedRead ? req.headers.origin!==undefined||req.headers.cookie!==undefined : req.headers.origin!==origin))return json(403)
    const length=Number(req.headers['content-length']??0)
    if(!Number.isSafeInteger(length)||length<0)return json(400)
    const action=path==='/portfolio/action'
    const handoffBody=path==='/handoff/preview'||path==='/handoff/export'||path==='/handoff/grant'
    const body=action||handoffBody||scopedRead
    if(!body&&length!==0)return json(403)
    if(scopedRead){
      const grant=req.headers['x-handoff-grant']
      if(!session||Date.now()>=expires||!handoff.permits(grant))return json(403,{ok:false,message:'Handoff grant unavailable.'})
      if(length<1||length>4096||req.headers['content-type']!=='application/json'){
        res.setHeader('Connection','close')
        return json(length>4096?413:400,{ok:false,message:'Invalid handoff request.'})
      }
      if(running)return json(409,{ok:false,message:'Another local request is in progress.'})
      running=true
      try{
        const payload=await readAction(req,length)
        if(!session||Date.now()>=expires||!handoff.permits(grant))return json(403,{ok:false,message:'Handoff grant unavailable.'})
        const reply=await handoff.read(grant,payload)
        if(!session||Date.now()>=expires||!handoff.permits(grant))return json(403,{ok:false,message:'Handoff grant unavailable.'})
        return json(reply.ok?200:reply.status,reply)
      }catch{return json(400,{ok:false,message:'Invalid or unavailable handoff request.'})}
      finally{running=false}
    }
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
    if(path==='/handoff/revoke')return json(200,handoff.revoke())
    if(path!=='/check'&&path!=='/portfolio'&&!action&&!handoffBody)return json(404)
    if(body&&(length<1||length>(handoffBody?4096:BODY_LIMIT)||req.headers['content-type']!=='application/json')){
      res.setHeader('Connection','close')
      return json(length>(handoffBody?4096:BODY_LIMIT)?413:400,{ok:false,message:'Invalid workspace request.'})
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
      if(body){
        try{payload=await readAction(req,length)}catch{return json(400,{ok:false,message:'Invalid workspace request.'})}
      }
      if(!authorized())return json(403)
      if(handoffBody){
        const reply=path==='/handoff/preview'?await handoff.preview(payload,expires):
          await handoff.share(path==='/handoff/export'?'export':'grant',payload,origin,expires)
        if(!authorized())return json(403)
        return json(reply.ok?200:reply.status,reply)
      }
      bridge??=new PortfolioBridge(profile)
      const reply=await bridge.request(action?'action':'view',payload)
      if(reply.ok&&action&&typeof payload==='object'&&payload!==null&&'kind' in payload&&payload.kind==='revoke'&&'project' in payload)
        handoff.revokeProject(payload.project)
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
