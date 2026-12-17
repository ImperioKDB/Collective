import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,appendFileSync,writeFileSync,symlinkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {start} from '../src/server.ts'
import {fixture,inspectFixture,gitProbe,sqliteProbe,mcpProbe} from '../src/probes.ts'

test('SQLite rolls back a disposable transaction',sqliteProbe)
test('MCP stdio initializes without exposing tools',mcpProbe)
test('Git scans leave both fixture trees unchanged',gitProbe)
test('unsupported Git configuration and outside roots are denied',t=>{
 const home=mkdtempSync(join(tmpdir(),'check-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const dir=fixture(home,'dashboard')
 appendFileSync(join(dir,'.git','config'),'\n[alias]\n  sample = status\n')
 assert.throws(()=>inspectFixture(home,dir),/unsupported configuration/)
 assert.throws(()=>inspectFixture(home,home),/outside fixture/)
})
test('links inside a fixture are rejected',t=>{
 const home=mkdtempSync(join(tmpdir(),'check-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const dir=fixture(home,'waitlist')
 symlinkSync(home,join(dir,'redirect'),'junction')
 assert.throws(()=>inspectFixture(home,dir),/link refused/)
})
test('unrecognized fixture output fails closed',t=>{
 const home=mkdtempSync(join(tmpdir(),'check-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const dir=fixture(home,'dashboard')
 writeFileSync(join(dir,'extra'),'extra')
 assert.throws(()=>inspectFixture(home,dir),/unexpected fixture state/)
})
test('loopback requires one-time launch, matching origin, cookie and CSRF',async t=>{
 const {origin,url,server}=await start()
 t.after(()=>{server.close();server.closeAllConnections()})
 const post=(path:string,headers:Record<string,string>)=>fetch(origin+path,{method:'POST',headers})
 const launch={'x-launch':url.split('#')[1]}
 assert.equal((await post('/session',launch)).status,403)
 assert.equal((await post('/session',{...launch,origin:'https://invalid.example'})).status,403)
 assert.equal((await post('/check',{origin})).status,403)
 const login=await post('/session',{...launch,origin})
 assert.equal(login.status,200)
 const raw=login.headers.get('set-cookie')!
 assert.match(raw,/HttpOnly; SameSite=Strict/)
 const cookie=raw.split(';')[0],csrf=(await login.json()).csrf
 const auth={cookie,origin,'x-csrf':csrf}
 assert.equal((await post('/session',{...launch,origin})).status,403)
 assert.equal((await post('/check',{cookie,origin})).status,403)
 assert.equal((await post('/check',{origin,'x-csrf':csrf})).status,403)
 assert.equal((await post('/check',{...auth,origin:'https://invalid.example'})).status,403)
 assert.equal((await post('/arbitrary',auth)).status,404)
 assert.deepEqual((await (await post('/check',auth)).json()).checks,[true,true,true])
 assert.equal((await post('/end',auth)).status,200)
 assert.equal((await post('/check',auth)).status,403)
})
test('expired session is denied',async t=>{
 const {origin,url,server}=await start(0)
 t.after(()=>{server.close();server.closeAllConnections()})
 const response=await fetch(origin+'/session',{method:'POST',headers:{origin,'x-launch':url.split('#')[1]}})
 const csrf=(await response.json()).csrf
 const cookie=response.headers.get('set-cookie')!.split(';')[0]
 assert.equal((await fetch(origin+'/check',{method:'POST',headers:{cookie,origin,'x-csrf':csrf}})).status,403)
})
test('a mismatched Host cannot fetch the app shell',async t=>{
 const {request}=await import('node:http')
 const {origin,server}=await start()
 t.after(()=>{server.close();server.closeAllConnections()})
 const status=await new Promise(resolve=>request(origin,{headers:{host:'invalid.example'}},r=>{r.resume();resolve(r.statusCode)}).end())
 assert.equal(status,403)
})
