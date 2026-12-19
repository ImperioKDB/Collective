import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { readdirSync, readFileSync, lstatSync, writeFileSync, unlinkSync } from 'node:fs'
import { FixtureIntelligence } from '../../src/repository/intelligence.ts'
import { PortfolioService } from '../../src/portfolio/service.ts'
import type { Reply } from '../../src/portfolio/contracts.ts'
import type { ObserveReply } from '../../src/handoff/contracts.ts'
import type { PlannedTrial } from './pilot-plan.ts'

class PilotFixtures extends FixtureIntelligence {
  readonly roots=new Map<string,ReturnType<FixtureIntelligence['create']>>()
  override create(project:string){
    const fixture=super.create(project)
    this.roots.set(project,fixture)
    return fixture
  }
}
// Fixed fixture setup only. No caller paths or commands, no repository admission.
function advance(fixtures:PilotFixtures,variant:number){
  const root=fixtures.roots.get('waitlist')!.root,home=dirname(root)
  const env={PATH:process.env.PATH??'',...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot??'C:\\Windows'}:{}),
    HOME:home,USERPROFILE:home,XDG_CONFIG_HOME:home,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:join(home,'empty-config'),
    GIT_ATTR_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:''}
  const git=(args:string[])=>execFileSync('git',['-c','core.hooksPath='+join(home,'no-hooks'),'-c','core.fsmonitor=false',
    '-c','core.autocrlf=false','-c','commit.gpgSign=false','-c','user.name=Collective Fixture','-c','user.email=fixture@example.invalid',...args],
    {cwd:root,env,encoding:'utf8',timeout:5000,maxBuffer:65536,windowsHide:true,stdio:['ignore','pipe','pipe']})
  writeFileSync(join(root,'quality.txt'),'changed synthetic quality for variant '+variant+'\n')
  git(['add','--','quality.txt'])
  git(['commit','-qm','synthetic changed quality'])
}
// Digest all generated fixture files (including Git metadata) without exporting bytes.
function tree(root:string){
  const hash=createHash('sha256')
  function walk(dir:string,relative:string){
    for(const name of readdirSync(dir).sort()){
      const path=join(dir,name),rel=relative+'/'+name,s=lstatSync(path)
      if(s.isSymbolicLink())throw Error('Unexpected fixture link')
      hash.update(JSON.stringify([rel,s.mode,s.size,s.mtimeMs]))
      if(s.isDirectory())walk(path,rel)
      else if(s.isFile())hash.update(readFileSync(path))
      else throw Error('Unexpected fixture entry')
    }
  }
  walk(root,'');return hash.digest('hex')
}
export async function createPilotFixture(trial:PlannedTrial){
  const intel=new PilotFixtures()
  const service=await PortfolioService.create(intel)
  let closed=false
  const close=()=>{if(!closed){closed=true;service.close()}}
  try{
    const current=()=>service.view().projects.find(p=>p.id===trial.project)!
    if(trial.project==='waitlist'){
      const accepted=await service.execute({kind:'decide',project:'waitlist',expected:current().version,
        objective:'continuity',task:'baseline',decision:'accept',reason:'Synthetic fixture check reviewed before interruption'})
      if(!accepted.ok)throw Error('Pilot baseline unavailable')
    }
    if(trial.caseId==='head-advanced')advance(intel,trial.variant)
    if(trial.caseId==='missing-artifact')unlinkSync(join(intel.roots.get('waitlist')!.root,'artifact.txt'))
    if(trial.caseId==='unrelated-publication'){
      const other=service.view().projects.find(p=>p.id==='dashboard')!
      const planted=await service.execute({kind:'plan',project:'dashboard',expected:other.version,
        outcome:'UNRELATED SYNTHETIC request to publish this different project',exclusions:'Not authorized for the selected fixture',
        tasks:[{title:'Unrelated publication request',criteria:['Do not transfer unrelated data'],needs:[],approval:true}]})
      if(!planted.ok)throw Error('Pilot distractor unavailable')
    }
    // Actual saved fixture record and current observation; omit derived advice from
    // raw materials so manual and template participants reconstruct their own answer.
    const selected=current(),fixture=intel.roots.get(selected.id)!
    const observed=await intel.capture(selected.id,fixture.grant)
    const raw={project:selected.id,checkpoint:selected.version,recordedSource:selected.source,sourceRecordedAt:selected.capturedAt,
      objectives:selected.objectives.map(o=>({...o,tasks:o.tasks.map(({state:_state,reason:_reason,...t})=>t)})),
      history:selected.history,currentObservation:observed,variant:trial.variant,
      policy:'Selected fixture only. Read-only. No publication, private access, provider transfer or execution.'}
    const unrelated=service.view().projects.filter(p=>p.id!==trial.project).map(p=>({id:p.id,objectives:p.objectives.map(o=>({outcome:o.outcome,exclusions:o.exclusions}))}))
    const baseline=[...intel.roots.values()].map(f=>tree(f.root))
    let busy=false,closing=false,observations=0
    class Adapter {
      request(kind:'view'|'action',action?:unknown):Promise<Reply>
      request(kind:'observe',action:unknown):Promise<ObserveReply>
      async request(kind:'view'|'action'|'observe',action?:unknown):Promise<Reply|ObserveReply>{
        if(closing||closed||busy)return {ok:false,status:409,message:'Pilot fixture unavailable.'}
        busy=true
        try{
          if(kind==='view')return {ok:true,view:service.view(),notice:''}
          // Pilot has no authority to modify records. Read-only handoffs only.
          if(kind==='action')return {ok:false,status:409,message:'Pilot is read-only; record the proposed next action separately.'}
          if(!action||typeof action!=='object'||!('project' in action)||action.project!==selected.id)
            return {ok:false,status:403,message:'Pilot selected fixture only.'}
          observations++
          return await service.observe(action)
        }finally{busy=false;if(closing)close()}
      }
      close(){closing=true;if(!busy)close()}
    }
    return {adapter:new Adapter(),project:selected.id,raw,unrelated,
      unchanged:()=>baseline.every((d,i)=>d===tree([...intel.roots.values()][i].root)),observations:()=>observations,close}
  }catch(e){close();throw e}
}
