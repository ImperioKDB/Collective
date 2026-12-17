import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { probe } from './probes.ts'

export async function start(ttl=30*60_000){
  const dist=fileURLToPath(new URL('../dist/',import.meta.url))
  const files=new Map<string,[string,Buffer]>([['/',['text/html; charset=utf-8',readFileSync(join(dist,'index.html'))]]])
  for(const file of readdirSync(join(dist,'assets'))){
    if(/\.(js|css)$/.test(file))files.set('/assets/'+file,[file.endsWith('.js')?'text/javascript':'text/css',readFileSync(join(dist,'assets',file))])
  }
  const token=()=>randomBytes(32).toString('hex')
  let bootstrap=token(),session='',csrf='',origin='',expires=0,running=false
  const deadline=Date.now()+120_000
  const server=createServer(async(req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    function json(code:number,value:unknown={}){res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(value))}
    if('http://'+req.headers.host!==origin||req.headers.origin&&req.headers.origin!==origin)return json(403)
    const path=req.url??''
    const file=files.get(path)
    if(file&&req.method==='GET'){res.writeHead(200,{'Content-Type':file[0]});res.end(file[1]);return}
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['transfer-encoding']||Number(req.headers['content-length']??0)!==0)return json(403)
    const cookie='collective_'+origin.split(':').pop()
    if(path==='/session'&&bootstrap&&Date.now()<deadline&&req.headers['x-launch']===bootstrap){
      bootstrap='';session=token();csrf=token();expires=Date.now()+ttl
      res.setHeader('Set-Cookie',cookie+'='+session+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+Math.floor(ttl/1000))
      return json(200,{csrf})
    }
    if(!session||Date.now()>=expires||!req.headers.cookie?.split(/;\s*/).includes(cookie+'='+session)||req.headers['x-csrf']!==csrf)return json(403)
    if(path==='/end'){session='';csrf='';return json(200)}
    if(path!=='/check')return json(404)
    if(running)return json(409)
    running=true
    try{const result=await probe();if(!session||Date.now()>=expires)return json(403);json(200,result)}
    catch{json(500)}finally{running=false}
  })
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
  const address=server.address()
  if(!address||typeof address==='string')throw Error('loopback unavailable')
  origin='http://127.0.0.1:'+address.port
  return {server,origin,url:origin+'/#'+bootstrap}
}
if(import.meta.main){
  const {url}=await start()
  console.log('Open once within two minutes. Keep this link private. Ctrl+C stops Collective.\n'+url)
}
