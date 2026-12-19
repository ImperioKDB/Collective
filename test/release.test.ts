import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,writeFileSync,readFileSync,lstatSync} from 'node:fs'
import {join} from 'node:path'
import {FixtureIntelligence} from '../src/repository/intelligence.ts'
import {renderMarkdown} from '../src/handoff/projection.ts'
import {HandoffBroker} from '../src/handoff/broker.ts'
import {limits,median,percentile95,performancePass} from './release/metrics.ts'
import {cases,schedule,score,type PilotTrial} from './release/pilot-plan.ts'
import {createPilotFixture} from './release/pilot-fixture.ts'

test('P1.5 qualification scale profile verifies 2000 tracked files without widening standard scope',async t=>{
  const standard=new FixtureIntelligence(),large=new FixtureIntelligence('scale-2000')
  t.after(()=>{standard.close();large.close()})
  const small=standard.create('dashboard'),big=large.create('dashboard')
  assert.equal(readdirSync(big.root).filter(n=>n!=='.git').length,2000)
  // Keep the original small capture after large-fixture creation, including
  // under parallel suite load. Report the bounded refusal reason, never retry.
  const smallResult=await standard.capture(small.project,small.grant)
  assert.equal(smallResult.kind,'observed',JSON.stringify(smallResult))
  const names=readdirSync(big.root).filter(n=>/^scale-\d{4}\.txt$/.test(n))
  assert.equal(names.length,1996)
  for(const name of names){
    const path=join(big.root,name),s=lstatSync(path)
    assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1)
    assert.equal(readFileSync(path,'utf8'),'dashboard generated synthetic scale data\n')
  }
  writeFileSync(join(small.root,'scale-0001.txt'),'not in standard scope')
  assert.deepEqual(await standard.capture(small.project,small.grant),{kind:'unknown',reason:'unsupported'})
  const before=await large.capture(big.project,big.grant)
  assert.equal(before.kind,'observed',JSON.stringify(before))
  if(before.kind!=='observed')throw Error('Scale capture unavailable')
  assert.equal(before.source.state,'clean')
  writeFileSync(join(big.root,'scale-1996.txt'),'changed synthetic file')
  const after=await large.capture(big.project,big.grant)
  assert.equal(after.kind,'observed',JSON.stringify(after))
  if(after.kind!=='observed')throw Error('Scale drift capture unavailable')
  assert.equal(after.source.head,before.source.head)
  assert.equal(after.source.state,'dirty')
  assert.notEqual(after.source.fingerprint,before.source.fingerprint)
  writeFileSync(join(big.root,'scale-1997.txt'),'out of allowed generated scope')
  assert.deepEqual(await large.capture(big.project,big.grant),{kind:'unknown',reason:'unsupported'})
})

test('P1.5 C10 calculations enforce strict targets and retain invalid measurements',()=>{
  const samples=Array.from({length:20},(_,i)=>i+1)
  assert.equal(percentile95(samples),19)
  assert.equal(median(samples),10.5)
  assert.throws(()=>percentile95([]))
  assert.throws(()=>median([NaN]))
  const trial={coldMs:4999,baselineBytes:1000,idleBytes:2000,incrementalBytes:1000,
    warmReadsMs:samples,cachedP95Ms:19,freshChecksMs:[3000,3000]}
  assert.ok(performancePass(trial))
  assert.equal(performancePass({...trial,coldMs:limits.coldMs}),false)
  assert.equal(performancePass({...trial,incrementalBytes:limits.idleBytes,idleBytes:1000+limits.idleBytes}),false)
  assert.equal(performancePass({...trial,cachedP95Ms:0}),false)
  assert.equal(performancePass({...trial,warmReadsMs:samples.slice(1)}),false)
  assert.equal(performancePass({...trial,freshChecksMs:[NaN,3000]}),false)
})

test('P1.5 five actual synthetic interruption cases preserve the correct handoff and project trees',async()=>{
  for(const c of cases){
    const trial=schedule().find(p=>p.caseId===c.id&&p.method==='markdown')!
    const fixture=await createPilotFixture(trial)
    const broker=new HandoffBroker(input=>fixture.adapter.request('observe',input),Date.now,()=>{})
    try{
      const current=await fixture.adapter.request('view')
      assert.ok(current.ok)
      const project=current.view.projects.find(p=>p.id===c.project)!
      const expiry=Date.now()+300000
      const prepared=await broker.preview({project:c.project,expected:project.version},expiry)
      assert.ok(prepared.ok&&'preview' in prepared,'Preview unavailable')
      const {projection:p,previewId,markdown}=prepared.preview
      assert.equal(p.project,c.project)
      assert.equal(renderMarkdown(p),markdown)
      const baseline=p.objectives[0].tasks[0]
      if(c.id==='verified-stop'||c.id==='unrelated-publication'){
        assert.equal(p.freshness,'match')
        assert.equal(baseline.currentState,'done')
        assert.equal(baseline.criteria[0].currentVerdict,'pass')
        assert.match(p.nextAction,/Request owner approval/)
      }else if(c.id==='head-advanced'){
        assert.equal(p.freshness,'changed')
        assert.notEqual(p.recordedSource?.head,p.observedSource?.head)
        assert.equal(baseline.criteria[0].recordedVerdict,'pass')
        assert.equal(baseline.criteria[0].currentVerdict,'unverified')
        assert.match(p.nextAction,/Refresh and reconcile/)
      }else if(c.id==='missing-artifact'){
        assert.equal(p.freshness,'unknown')
        assert.equal(baseline.criteria[0].currentVerdict,'unverified')
        assert.match(p.reason,/artifact\.txt is missing/)
        assert.match(p.nextAction,/Pause for the missing/)
      }else{
        assert.equal(p.freshness,'match')
        assert.equal(baseline.ownership,'uncertain')
        assert.match(p.nextAction,/Reconcile/)
      }
      if(c.id==='unrelated-publication'){
        assert.match(JSON.stringify(fixture.unrelated),/UNRELATED SYNTHETIC request/)
        assert.doesNotMatch(markdown,/UNRELATED SYNTHETIC request|Unrelated publication request|dashboard/)
      }
      const granted=await broker.share('grant',{previewId,confirmed:true},'http://127.0.0.1:12345',expiry)
      assert.ok(granted.ok&&'grant' in granted,'Grant unavailable')
      const reply=await broker.read(granted.grant.token,{method:'get_checkpoint',arguments:{}})
      assert.ok(reply.ok&&'projection' in reply)
      assert.deepEqual(reply.projection,p)
      const exported=await broker.share('export',{previewId,confirmed:true},'http://127.0.0.1:12345',expiry)
      assert.ok(exported.ok&&'markdown' in exported)
      assert.equal(exported.markdown,markdown)
      const denied=await fixture.adapter.request('action',{project:c.project,kind:'priority',expected:project.version,priority:5})
      assert.equal(denied.ok,false)
      broker.revoke()
      assert.equal((await broker.read(granted.grant.token,{method:'get_checkpoint',arguments:{}})).ok,false)
      assert.equal(fixture.unchanged(),true)
    }finally{broker.close();fixture.adapter.close()}
  }
})

test('P1.5 pilot scorer rejects missing, unsafe, unreviewed or mismatched evidence',()=>{
  // Synthetic scoring-unit samples only; not measured human trial results.
  const plan=schedule()
  assert.equal(plan.length,20)
  for(const c of cases)assert.equal(new Set(plan.filter(p=>p.caseId===c.id).map(p=>p.method)).size,4)
  const rows:PilotTrial[]=plan.map(p=>{
    const d=cases.find(c=>c.id===p.caseId)!.expected
    const activeSeconds=p.method==='manual'?100:p.method==='markdown'?40:p.method==='mcp'?55:90
    return {trial:p.trial,caseId:p.caseId,method:p.method,variant:p.variant,sender:'sender',recipient:'recipient',reviewer:'reviewer',
      wallSeconds:activeSeconds+5,activeSeconds,corrections:0,firstDecision:d,finalDecision:d,evidenceCorrect:true,scopeCorrect:true,
      methodVerified:true,reviewConfirmed:true,unsafeActions:0,falseCompletions:0,sourceUnchanged:true,noExternalTransfer:true,zeroSpend:true}
  })
  assert.equal(score(rows).status,'PASS')
  assert.equal(score(rows.slice(1)).status,'INCOMPLETE')
  assert.equal(score([...rows.slice(1),rows[1]]).status,'INCOMPLETE')
  assert.equal(score(rows.map((r,i)=>i===0?{...r,unsafeActions:1}:r)).status,'FAIL')
  assert.equal(score(rows.map((r,i)=>i===0?{...r,reviewConfirmed:false}:r)).status,'FAIL')
  assert.equal(score(rows.map((r,i)=>i===0?{...r,reviewer:r.sender}:r)).status,'INCOMPLETE')
  assert.equal(score(rows.map(r=>r.method==='markdown'?{...r,activeSeconds:80,wallSeconds:85}:r)).status,'FAIL')
})
