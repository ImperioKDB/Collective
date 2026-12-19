import { fork, execFileSync, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { performancePass, percentile95, median, limits, type Trial } from './metrics.ts'
import { workspaceEnvironment } from '../../src/portfolio/bridge.ts'
import type { Workspace } from '../../src/portfolio/contracts.ts'
import type { FixtureProfile } from '../../src/repository/intelligence.ts'
import type { SeedPhase } from '../../src/portfolio/service.ts'

if(process.platform!=='win32')throw Error('C10 requires Windows; NOT RUN on this platform')
const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
type ProcessRow={ProcessId:number;ParentProcessId:number;WorkingSetSize:number|string}
function treeBytes(){
  // Local CIM query returns numeric process relationships and working set only.
  // No command lines, account identities, environment values or names are retained.
  const raw=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    '$ErrorActionPreference="Stop"; Get-CimInstance Win32_Process | Where-Object {$_.ProcessId -ne $PID} | Select-Object ProcessId,ParentProcessId,WorkingSetSize | ConvertTo-Json -Compress'],
    {encoding:'utf8',timeout:15000,maxBuffer:4*1024*1024,windowsHide:true})
  const value:unknown=JSON.parse(raw)
  const rows=(Array.isArray(value)?value:[value]) as ProcessRow[]
  const ids=new Set([process.pid])
  for(let changed=true;changed;){
    changed=false
    for(const row of rows)if(ids.has(row.ParentProcessId)&&!ids.has(row.ProcessId)){ids.add(row.ProcessId);changed=true}
  }
  const selected=rows.filter(r=>ids.has(r.ProcessId))
  assert.ok(selected.some(r=>r.ProcessId===process.pid))
  const sizes=selected.map(r=>Number(r.WorkingSetSize))
  assert.ok(sizes.every(v=>Number.isFinite(v)&&v>=0))
  return sizes.reduce((a,v)=>a+v,0)
}
async function idleSample(){
  const samples:number[]=[]
  for(let i=0;i<3;i++){await sleep(750);samples.push(treeBytes())}
  return median(samples)
}
function ready(child:ChildProcess):Promise<{origin:string;url:string}>{
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('App launch timed out')),150000)
    child.once('error',()=>{clearTimeout(timer);reject(Error('App launch failed'))})
    child.once('exit',()=>{clearTimeout(timer);reject(Error('App exited before launch'))})
    child.once('message',message=>{
      clearTimeout(timer)
      if(!message||typeof message!=='object'||!('origin' in message)||!('url' in message)||
        typeof message.origin!=='string'||typeof message.url!=='string'||
        !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(message.origin)||
        !message.url.startsWith(message.origin+'/#'))return reject(Error('Invalid local launch'))
      resolve({origin:message.origin,url:message.url})
    })
  })
}
async function stop(child:ChildProcess){
  if(child.exitCode!==null||child.signalCode!==null)return
  const exited=new Promise<boolean>(resolve=>{
    const timer=setTimeout(()=>resolve(false),15000)
    child.once('exit',()=>{clearTimeout(timer);resolve(true)})
  })
  if(child.connected)child.send('stop',()=>{})
  if(!await exited){child.kill();throw Error('Graceful app cleanup failed')}
}
type SetupPhase = {project:'dashboard'|'waitlist'; phase:SeedPhase; elapsedMs:number}
async function trial(profile:FixtureProfile):Promise<Trial & {setupPhases:SetupPhase[]}>{
  let stage='browser startup'
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'msedge'})
  let child:ChildProcess|undefined
  const setupPhases:SetupPhase[]=[]
  try{
    const context=await browser.newContext({viewport:{width:1440,height:820},reducedMotion:'reduce'})
    let allowedOrigin=''
    const outside:string[]=[]
    await context.route('**/*',route=>{
      if(allowedOrigin&&new URL(route.request().url()).origin===allowedOrigin)return route.continue()
      outside.push('denied');return route.abort()
    })
    const page=await context.newPage()
    const errors:string[]=[]
    page.on('pageerror',()=>errors.push('page error'))
    stage='baseline memory'
    const baselineBytes=await idleSample()
    stage='cold launch'
    const started=performance.now()
    child=fork(fileURLToPath(new URL('./serve.ts',import.meta.url)),[profile],
      {execArgv:[],env:workspaceEnvironment(),stdio:['ignore','ignore','pipe','ipc']})
    const lines=createInterface({input:child.stderr!})
    lines.on('line',line=>{
      const match=/^collective-scale-phase (dashboard|waitlist) (fixture-create|fixture-capture|memory-seed) (\d+(?:\.\d+)?)$/.exec(line)
      if(match&&setupPhases.length<6)setupPhases.push({project:match[1] as SetupPhase['project'],phase:match[2] as SeedPhase,elapsedMs:Number(match[3])})
    })
    const launch=await ready(child)
    allowedOrigin=launch.origin
    // Time includes the new app process, fixture generation, worker initialization,
    // repository capture and first usable portfolio; blank installed browser prestarted.
    await page.goto(launch.url,{timeout:150000})
    await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor({timeout:150000})
    await page.getByRole('heading',{name:'Reconcile interrupted review',exact:true}).waitFor({timeout:150000})
    assert.equal(await page.getByRole('button',{name:'Refresh evidence',exact:true}).isEnabled(),true)
    const coldMs=performance.now()-started
    stage='idle memory'
    const idleBytes=await idleSample()
    const incrementalBytes=idleBytes-baselineBytes
    const read=()=>page.evaluate(async()=>{
      const before=performance.now()
      const response=await fetch('/portfolio',{method:'POST',headers:{'X-CSRF':sessionStorage.getItem('csrf')??''},cache:'no-store'})
      if(!response.ok)throw Error('Cached read denied')
      const value=await response.json()
      if(!value.ok)throw Error('Cached workspace unavailable')
      return {elapsed:performance.now()-before,view:value.view as Workspace}
    })
    stage='cached reads'
    const warmReadsMs:number[]=[]
    let workspace:Workspace|undefined
    for(let i=0;i<20;i++){
      const readResult=await read()
      assert.deepEqual(readResult.view.projects.map(p=>p.id).sort(),['dashboard','waitlist'])
      assert.ok(readResult.view.projects.every(p=>p.source?.state==='clean'))
      if(workspace)assert.deepEqual(readResult.view,workspace,'Cached read unexpectedly changed saved record')
      workspace=readResult.view
      warmReadsMs.push(readResult.elapsed)
    }
    // Fresh checks are distinct from cached reads and are not used to improve C10 p95.
    stage='fresh checks'
    const freshChecksMs:number[]=[]
    for(const project of workspace!.projects){
      const result=await page.evaluate(async p=>{
        const before=performance.now()
        const response=await fetch('/portfolio/action',{method:'POST',headers:{
          'X-CSRF':sessionStorage.getItem('csrf')??'','Content-Type':'application/json'},
          body:JSON.stringify({kind:'refresh',project:p.id,expected:p.version}),cache:'no-store'})
        const value=await response.json()
        return {elapsed:performance.now()-before,ok:response.ok&&value.ok,view:value.view as Workspace}
      },{id:project.id,version:project.version})
      assert.ok(result.ok,'Fresh check did not complete')
      const refreshed=result.view.projects.find(p=>p.id===project.id)
      assert.equal(refreshed?.version,project.version+1)
      assert.equal(refreshed?.source?.state,'clean')
      freshChecksMs.push(result.elapsed)
    }
    assert.deepEqual(outside,[])
    assert.deepEqual(errors,[])
    stage='session end'
    await page.getByRole('button',{name:'End session'}).click()
    await page.getByRole('heading',{name:'Session ended.'}).waitFor()
    return {coldMs,baselineBytes,idleBytes,incrementalBytes,warmReadsMs,cachedP95Ms:percentile95(warmReadsMs),freshChecksMs,setupPhases}
  }catch{throw Error('C10 incomplete: '+stage)}finally{
    try{if(child)await stop(child)}finally{await browser.close()}
  }
}
const results:Array<{profile:FixtureProfile;run:number;status:'PASS'|'FAIL'|'NOT RUN';metrics?:(Trial & {setupPhases:SetupPhase[]});reason?:string}>=[]
// One small-profile reference, three separate cold app processes at the actual limit.
for(const profile of ['standard','scale-2000','scale-2000','scale-2000'] as const){
  const run=results.length+1
  console.log('C10 trial '+run+' '+profile)
  try{
    const metrics=await trial(profile)
    const row={profile,run,status:performancePass(metrics)?'PASS' as const:'FAIL' as const,metrics}
    results.push(row);console.log(JSON.stringify(row))
  }catch(e){
    const reason=e instanceof Error&&/^C10 incomplete: (baseline memory|cold launch|idle memory|cached reads|fresh checks|session end)$/.test(e.message)?e.message:'Trial incomplete: browser startup or cleanup.'
    const row={profile,run,status:'FAIL' as const,reason}
    results.push(row);console.log(JSON.stringify(row))
  }
}
const passed=results.length===4&&results.every(r=>r.status==='PASS')
console.log(JSON.stringify({criterion:'C10',status:passed?'PASS':results.some(r=>r.status==='FAIL')?'FAIL':'NOT RUN',
  measurement:'Cold app process with prestarted blank browser; generated fixture setup included; working-set delta includes driver, browser and app descendants (shared pages may be counted twice); MB decimal; 20 HTTP cached reads per trial; fresh checks separate.',
  trackedFilesPerProject:{standard:4,'scale-2000':2000},limits,results}))
if(!passed)process.exitCode=1
