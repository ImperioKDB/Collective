import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start } from '../src/server.ts'
import { workspaceEnvironment } from '../src/portfolio/bridge.ts'
import { WorkspaceSetupError } from '../src/portfolio/service.ts'
import { actionSchema, type Workspace, type ProjectId } from '../src/portfolio/contracts.ts'

test('P1.3 worker environment normalizes Windows key casing and excludes unrelated settings', () => {
  const windows = workspaceEnvironment({
    Path:'C:\\Synthetic\\Git', SYSTEMROOT:'C:\\Windows', Temp:'C:\\Synthetic\\Temp',
    tmp:'C:\\Synthetic\\Tmp', GIT_CONFIG_GLOBAL:'outside-fixture', SECRET:'synthetic-secret',
  }, 'win32')
  assert.deepEqual(windows, {
    PATH:'C:\\Synthetic\\Git', SystemRoot:'C:\\Windows', TEMP:'C:\\Synthetic\\Temp', TMP:'C:\\Synthetic\\Tmp',
  })
  assert.deepEqual(workspaceEnvironment({ PATH:'/synthetic/bin', TMPDIR:'/synthetic/tmp', Path:'ignored', SECRET:'ignored' }, 'linux'),
    { PATH:'/synthetic/bin', TMPDIR:'/synthetic/tmp' })
  assert.deepEqual(workspaceEnvironment({ Path:'fallback', PATH:'canonical' }, 'win32'), { PATH:'canonical' })
})

test('P1.3 startup diagnostics expose only fixed stages and allowlisted codes', () => {
  const known = new WorkspaceSetupError('fixture-create', { code:'ENOENT', message:'private synthetic path' })
  const other = new WorkspaceSetupError('memory-seed', { code:'synthetic-secret', message:'private synthetic output' })
  assert.equal(known.detail, 'fixture-create: ENOENT')
  assert.equal(other.detail, 'memory-seed')
  assert.equal(new WorkspaceSetupError('local-resources').detail, 'local-resources')
})

test('P1.3 strict workspace actions reject external inputs and unconfirmed decisions', () => {
  const base = { project:'dashboard', expected:4 }
  assert.ok(actionSchema.safeParse({ ...base, kind:'refresh' }).success)
  for (const value of [
    { ...base, kind:'refresh', path:'outside-fixture' },
    { ...base, kind:'refresh', project:'other' },
    { ...base, kind:'refresh', actor:'reviewer' },
    { ...base, kind:'refresh', expected:0 },
    { ...base, kind:'revoke', confirmed:false },
    { ...base, kind:'approve', objective:'continuity', task:'review', reason:'note', confirmed:false },
    { ...base, kind:'report', objective:'continuity', task:'review', criterion:'reviewed', reference:'claim', result:'pass', proof:{kind:'check'} },
    { ...base, kind:'plan', outcome:'', exclusions:'synthetic', tasks:[] },
    { ...base, kind:'priority', priority:9 },
  ]) assert.equal(actionSchema.safeParse(value).success,false)
})

test('P1.3 authenticated fixture workspace preserves scope, task gates, history and optimistic revision fencing', async t => {
  const {server,origin,url}=await start()
  t.after(()=>{server.close();server.closeAllConnections()})
  const post=(path:string,headers:Record<string,string>,body?:unknown)=>fetch(origin+path,{
    method:'POST',headers:body===undefined?headers:{...headers,'content-type':'application/json'},
    body:body===undefined?undefined:JSON.stringify(body),
  })
  assert.equal((await post('/portfolio',{origin})).status,403)
  assert.equal((await fetch(origin+'/portfolio')).status,403)
  const login=await post('/session',{origin,'x-launch':url.split('#')[1]})
  assert.equal(login.status,200)
  const auth={origin,cookie:login.headers.get('set-cookie')!.split(';')[0],'x-csrf':(await login.json()).csrf}
  assert.equal((await post('/portfolio',{...auth,'x-csrf':'invalid'})).status,403)
  assert.equal((await post('/portfolio/action',{...auth,origin:'https://invalid.example'},{kind:'refresh'})).status,403)
  assert.equal((await post('/portfolio',auth,{unexpected:true})).status,403)
  const open=await post('/portfolio',auth)
  const initial=await open.json()
  assert.equal(open.status,200,JSON.stringify(initial))
  assert.equal(initial.ok,true,JSON.stringify(initial))
  let view=initial.view as Workspace
  assert.equal(view.scope,'disposable-fixtures')
  assert.deepEqual(view.projects.map(p=>p.id),['dashboard','waitlist'])
  assert.equal(JSON.stringify(view).includes('collective-intel-'),false)
  assert.equal(JSON.stringify(view).includes('"grant"'),false)
  assert.equal(JSON.stringify(view).includes('"root"'),false)
  const project=(id:ProjectId)=>view.projects.find(p=>p.id===id)!
  const task=(id:ProjectId,taskId:string)=>project(id).objectives[0].tasks.find(t=>t.id===taskId)!
  assert.equal(task('dashboard','review').state,'blocked')
  assert.ok(task('dashboard','review').uncertain)
  assert.equal(task('dashboard','handoff').state,'pending')
  assert.equal(task('waitlist','approval').state,'awaiting_approval')
  assert.equal(task('waitlist','baseline').state,'in_review')
  assert.equal(task('waitlist','baseline').criteria[0].verdict,'pass')
  const d=project('dashboard').version
  assert.equal((await post('/portfolio/action',auth,{project:'dashboard',expected:d,kind:'refresh',path:'outside'})).status,400)
  const malformed=await fetch(origin+'/portfolio/action',{method:'POST',headers:{...auth,'content-type':'application/json'},body:'{'})
  assert.equal(malformed.status,400)
  assert.equal((await post('/portfolio/action',auth,{project:'dashboard',expected:d,kind:'plan',outcome:'Synthetic',exclusions:'No publication',tasks:[{title:'A',criteria:['A'],needs:[0],approval:false}]})).status,400)
  const apply=async(id:ProjectId,action:Record<string,unknown>,expectedStatus=200)=>{
    const response=await post('/portfolio/action',auth,{project:id,expected:project(id).version,...action})
    const reply=await response.json()
    assert.equal(response.status,expectedStatus,JSON.stringify(reply))
    assert.equal(reply.ok,expectedStatus===200)
    if(reply.view)view=reply.view as Workspace
    return reply
  }
  await apply('dashboard',{kind:'priority',priority:5})
  assert.equal(view.projects[0].id,'waitlist')
  await apply('dashboard',{kind:'priority',priority:2,expected:d},409)
  assert.equal(project('dashboard').priority,5)

  const review={objective:'continuity',task:'review'}
  await apply('dashboard',{kind:'claim',...review},409)
  await apply('dashboard',{kind:'reconcile',...review,confirmed:true,reason:'Synthetic fixture has no external action'})
  assert.equal(task('dashboard','review').state,'ready')
  await apply('dashboard',{kind:'claim',...review})
  assert.equal(task('dashboard','review').state,'running')
  await apply('dashboard',{kind:'submit',...review,summary:'Synthetic reported result'})
  assert.equal(task('dashboard','review').state,'in_review')
  await apply('dashboard',{kind:'report',...review,criterion:'reviewed',reference:'Founder reported pass',result:'pass'})
  assert.equal(task('dashboard','review').criteria[0].verdict,'unverified')
  await apply('dashboard',{kind:'decide',...review,decision:'accept',reason:'Attempt without independent evidence'},409)
  assert.equal(task('dashboard','review').state,'in_review')
  assert.equal(task('dashboard','handoff').state,'pending')

  const baseline={objective:'continuity',task:'baseline'}
  await apply('waitlist',{kind:'decide',...baseline,decision:'accept',reason:'Reviewed the actual synthetic clean capture'})
  assert.equal(task('waitlist','baseline').state,'done')
  await apply('waitlist',{kind:'approve',objective:'continuity',task:'approval',confirmed:true,reason:'Local fixture scope only'})
  assert.equal(task('waitlist','approval').state,'ready')
  await apply('waitlist',{kind:'decide',...baseline,decision:'reopen',reason:'Recheck prior evidence'})
  assert.equal(task('waitlist','baseline').state,'ready')
  assert.ok(project('waitlist').history.some(h=>h.label==='Owner decision: accept'&&h.accepted?.[0].verdict==='pass'))

  await apply('dashboard',{kind:'plan',outcome:'Synthetic objective',exclusions:'No publication',tasks:[
    {title:'Inspect fixture',criteria:['Record the inspection'],needs:[],approval:false},
    {title:'Review result',criteria:['Check the record'],needs:[0],approval:true},
  ]})
  const planned=project('dashboard').objectives.find(o=>o.outcome==='Synthetic objective')!
  assert.equal(planned.tasks[0].state,'ready')
  assert.deepEqual(planned.tasks[1].needs,['task-1'])
  assert.equal(planned.tasks[1].state,'pending')
  await apply('dashboard',{kind:'refresh'})
  assert.equal(project('dashboard').source?.state,'clean')
  const version=project('dashboard').version
  const reopened=await post('/portfolio',auth)
  assert.equal(reopened.status,200)
  view=(await reopened.json()).view
  assert.equal(project('dashboard').version,version)
  assert.equal(task('dashboard','review').criteria[0].verdict,'unverified')

  await apply('waitlist',{kind:'revoke',confirmed:true})
  assert.equal(project('waitlist').access,'revoked')
  assert.equal(project('waitlist').source?.state,'unknown')
  assert.equal(project('waitlist').next.state,'blocked')
  for(const objective of project('waitlist').objectives){
    for(const item of objective.tasks){
      assert.equal(item.state,'blocked')
      assert.equal(item.reason,'Fixture access revoked; no further task actions permitted.')
    }
  }
  assert.ok(project('waitlist').history.some(h=>h.accepted?.[0].verdict==='pass'))
  await apply('waitlist',{kind:'refresh'},409)
  assert.equal((await post('/end',auth)).status,200)
  assert.equal((await post('/portfolio',auth)).status,403)
  assert.equal((await post('/portfolio/action',auth,{project:'dashboard',expected:version,kind:'refresh'})).status,403)
})
