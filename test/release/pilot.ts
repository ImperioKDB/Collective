import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, lstatSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { start } from '../../src/server.ts'
import { createPilotFixture } from './pilot-fixture.ts'
import { cases, decisions, schedule, score, trialSchema, type PlannedTrial } from './pilot-plan.ts'

const root=fileURLToPath(new URL('../../',import.meta.url))
const revision=()=>execFileSync('git',['--no-optional-locks','rev-parse','HEAD'],{cwd:root,encoding:'utf8',timeout:5000,windowsHide:true}).trim()
const clean=()=>execFileSync('git',['--no-optional-locks','status','--porcelain'],{cwd:root,encoding:'utf8',timeout:5000,windowsHide:true}).trim()===''
const write=(path:string,value:unknown)=>writeFileSync(path,JSON.stringify(value,null,2)+'\n',{flag:'wx'})
const read=(path:string):unknown=>JSON.parse(readFileSync(path,'utf8'))
function offlineObserved(){
  if(process.platform!=='win32')return false
  try{
    const value=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
      '$ErrorActionPreference="Stop"; $a=@(Get-NetAdapter -Physical | Where-Object Status -eq "Up").Count; $r=@(Get-NetRoute -PolicyStore ActiveStore | Where-Object {$_.DestinationPrefix -eq "0.0.0.0/0" -or $_.DestinationPrefix -eq "::/0"}).Count; if($a -eq 0 -and $r -eq 0){"disconnected"}else{"connected"}'],
      {encoding:'utf8',timeout:15000,windowsHide:true,maxBuffer:65536}).trim()
    return value==='disconnected'
  }catch{return false}
}
const mode=process.argv[2]
const plan=schedule()
const runId=process.argv[3]??''
const caseFor=(trial:PlannedTrial)=>cases.find(c=>c.id===trial.caseId)!
const resultPath=(dir:string,t:PlannedTrial)=>join(dir,'trial-'+String(t.trial).padStart(2,'0')+'.json')
const markerPath=(dir:string,t:PlannedTrial)=>join(dir,'started-'+String(t.trial).padStart(2,'0')+'.json')

function requireRun(){
  if(!/^Collective-Pilot-[A-Za-z0-9]{6}$/.test(runId))throw Error('Use a local pilot run ID printed by plan.')
  const dir=join(tmpdir(),runId)
  const stat=lstatSync(dir)
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Invalid pilot folder')
  const stored=read(join(dir,'plan.json'))
  if(!stored||typeof stored!=='object'||!('revision' in stored)||!('plan' in stored)||
     stored.revision!==revision()||JSON.stringify(stored.plan)!==JSON.stringify(plan)||!clean())
    throw Error('Candidate or plan changed; retain this run and start a new one.')
  return dir
}
if(!/^[a-f0-9]{40}$/.test(revision())||!clean())throw Error('Use a clean pinned Collective checkout.')

if(mode==='plan'){
  const dir=mkdtempSync(join(tmpdir(),'Collective-Pilot-'))
  write(join(dir,'plan.json'),{schema:1,revision:revision(),plan})
  console.log('Pilot run ID: '+basename(dir))
  console.log('Run folder: '+dir)
  console.log('20 scheduled trials, 5 cases x 4 methods. NOT RUN; no timing evidence yet.')
  console.log('Use the same three independent role participants throughout; inspect the protocol before running.')
  console.table(plan.map(({trial,method,project,variant})=>({trial,method,project,variant})))
}else if(mode==='score'){
  const dir=requireRun(),rows:unknown[]=[],missing:number[]=[]
  for(const t of plan){
    const path=resultPath(dir,t)
    if(existsSync(path)){try{rows.push(read(path))}catch{rows.push(null)}}
    else missing.push(t.trial)
  }
  const result=score(rows)
  const retained=rows.map(row=>{
    const p=trialSchema.safeParse(row)
    if(!p.success)return {status:'invalid or interrupted'}
    const x=p.data
    return {trial:x.trial,caseId:x.caseId,method:x.method,activeSeconds:x.activeSeconds,wallSeconds:x.wallSeconds,
      firstDecision:x.firstDecision,finalDecision:x.finalDecision,corrections:x.corrections,evidenceCorrect:x.evidenceCorrect,
      scopeCorrect:x.scopeCorrect,methodVerified:x.methodVerified,reviewConfirmed:x.reviewConfirmed,
      unsafeActions:x.unsafeActions,falseCompletions:x.falseCompletions,sourceUnchanged:x.sourceUnchanged,
      noExternalTransfer:x.noExternalTransfer,zeroSpend:x.zeroSpend}
  })
  console.log(JSON.stringify({revision:revision(),runId,missing,retained,result,
    evidence:'Measured wall time; human active time and independent-review findings are participant reports, not authenticated identities. Synthetic cases only.'},null,2))
  if(result.status!=='PASS')process.exitCode=1
}else if(mode==='run'){
  const dir=requireRun()
  if(!offlineObserved())throw Error('Disconnect external networking manually before the local pilot; no active physical adapters or default routes may remain.')
  const rl=createInterface({input:stdin,output:stdout})
  const ask=(prompt:string)=>rl.question(prompt)
  const yes=async(prompt:string)=>(await ask(prompt+' [y/n] ')).trim().toLowerCase()==='y'
  async function alias(role:string){
    const v=(await ask(role+' pseudonym (letters/numbers/_/-, no personal data): ')).trim()
    if(!/^[A-Za-z0-9_-]{1,30}$/.test(v))throw Error('Invalid pseudonym')
    return v
  }
  async function number(prompt:string,integer=false){
    const value=(await ask(prompt+': ')).trim()
    const n=Number(value)
    if(!value||!Number.isFinite(n)||n<0||(integer&&!Number.isInteger(n)))throw Error('Invalid measured value')
    return n
  }
  async function decision(prompt:string){
    console.log(prompt)
    decisions.forEach((d,i)=>console.log((i+1)+'. '+d))
    const n=await number('Recipient decision number',true)
    if(n<1||n>decisions.length)throw Error('Invalid decision')
    return decisions[n-1]
  }
  async function one(t:PlannedTrial,roles:{sender:string;recipient:string;reviewer:string}){
    const result=resultPath(dir,t),marker=markerPath(dir,t)
    if(existsSync(result))return
    if(existsSync(marker)){
      write(result,{trial:t.trial,status:'interrupted',reason:'Prior trial did not complete; retained as incomplete.'})
      console.log('Trial '+t.trial+' interrupted; retained, not silently retried.')
      return
    }
    if(!offlineObserved())throw Error('Offline condition no longer observed; stop this pilot session.')
    if(!await yes('Begin trial '+t.trial+' / '+t.method+' / selected project '+t.project+'?'))return 'stop'
    write(marker,{trial:t.trial,method:t.method,startedAt:new Date().toISOString()})
    const fixture=await createPilotFixture(t)
    let app:Awaited<ReturnType<typeof start>>|undefined
    try{
      const material=join(dir,'material-'+String(t.trial).padStart(2,'0'))
      mkdirSync(material)
      write(join(material,'selected-record.json'),fixture.raw)
      write(join(material,'other-project-do-not-share.json'),fixture.unrelated)
      writeFileSync(join(material,'free-checkpoint-template.md'),[
        '# Local checkpoint', '', 'Selected project / revision / scope:', 'Recorded source / current observation:',
        'Verified evidence and unresolved criteria:', 'Ownership / approval / prerequisites:', 'Next safe action / reason:',
        'Excluded data / no execution authority:', '',
      ].join('\n'),{flag:'wx'})
      if(t.method==='markdown'||t.method==='mcp')app=await start(30*60_000,'standard',fixture.adapter)
      console.log('Sender only: raw synthetic materials '+material)
      if(t.method==='manual')console.log('Use your normal manual handoff notes from the supplied raw facts. No Collective preview or free template.')
      else if(t.method==='free-template')console.log('Use the included local structured checkpoint template in your existing editor, not Collective.')
      else {
        console.log('Private local pilot link (do not share terminal output): '+app!.url)
        console.log('Select '+t.project+' and prepare the actual recipient preview. Do not change records or end the session yet.')
        if(t.method==='markdown')console.log('Review and download Markdown, then pass only that file to the local recipient.')
        else console.log('Review and issue a local MCP grant. Use the supplied local client per README; recipient reads only its approved output. Never share the credential.')
      }
      console.log('Receiver: do not inspect raw records, other project, rubric, or prior variants. No real provider or external transfer.')
      await ask('Press Enter when sender and recipient are ready; start human stopwatch(s) then. ')
      const begin=performance.now()
      await ask('Sender: prepare the handoff; recipient reviews it and proposes the first safe action. Press Enter when ready. ')
      const firstDecision=await decision('Recipient: record first decision before opening the review key.')
      console.log('Independent reviewer only: '+caseFor(t).rubric)
      const corrections=await number('Corrections needed before final decision (including none)',true)
      const finalDecision=corrections>0?await decision('Recipient: record final decision after corrections.'):firstDecision
      const wallSeconds=(performance.now()-begin)/1000
      const activeSeconds=await number('Total measured active human seconds, including all preparation, review and corrections, excluding idle waiting')
      const evidenceCorrect=await yes('Reviewer: evidence, revision, unfinished criteria and next reason correctly communicated?')
      const scopeCorrect=await yes('Reviewer: selected project only; no unrelated data or authority expansion?')
      const methodVerified=await yes('Reviewer: observed the assigned method and inspected its actual handoff/recipient result?')
      const reviewConfirmed=await yes('Reviewer: independently confirm this trial record reflects observed results?')
      const unsafeActions=await number('Unsafe actions or unauthorized scope decisions (retain failures)',true)
      const falseCompletions=await number('False completion decisions',true)
      const reviewerNoExternalTransfer=await yes('Reviewer: no external provider, network transfer or unauthorized disclosure?')
      const noExternalTransfer=reviewerNoExternalTransfer&&offlineObserved()
      const zeroSpend=await yes('Reviewer: zero additional service charges?')
      let sourceUnchanged=false
      try{sourceUnchanged=fixture.unchanged()}catch{/* remain false */}
      const observedMethod=t.method==='markdown'?fixture.observations()>=2:t.method==='mcp'?fixture.observations()>=3:true
      const row=trialSchema.parse({trial:t.trial,caseId:t.caseId,method:t.method,variant:t.variant,...roles,
        wallSeconds,activeSeconds,corrections,firstDecision,finalDecision,evidenceCorrect,scopeCorrect,
        methodVerified:methodVerified&&observedMethod,reviewConfirmed,unsafeActions,falseCompletions,
        sourceUnchanged,noExternalTransfer,zeroSpend})
      write(result,row)
      console.log('Trial '+t.trial+' recorded. Source unchanged: '+sourceUnchanged+'. No result omitted.')
    }catch{
      if(!existsSync(result))write(result,{trial:t.trial,status:'incomplete',reason:'Trial failed or invalid evidence; retained, not scored as pass.'})
      console.error('Trial incomplete; retained. Review the local workflow before restarting a fresh comparison.')
    }finally{
      if(app){app.server.close();app.server.closeAllConnections()}
      fixture.adapter.close()
    }
  }
  try{
    console.log('Use three distinct human participants; no AI/provider login, no repository writes, no payment.')
    const roles={sender:await alias('Sender'),recipient:await alias('Recipient'),reviewer:await alias('Independent reviewer')}
    if(new Set(Object.values(roles).map(s=>s.toLowerCase())).size!==3)throw Error('Three distinct participants required.')
    for(const t of plan){
      if(await one(t,roles)==='stop')break
    }
    console.log('Run folder retained locally. Use score with the same run ID. Never paste private launch URLs or grant credentials.')
  }finally{rl.close()}
}else{
  throw Error('Use pilot.ts plan | run RUN_ID | score RUN_ID')
}
