import { HandoffPanel, type HandoffRequest } from '../handoff/HandoffPanel.tsx'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Action, EvidenceView, ObjectiveView, ProjectView, TaskView, Workspace as WorkspaceData } from './contracts.ts'

const states: Record<string,string> = { blocked:'Blocked', awaiting_approval:'Awaiting approval', in_review:'In review', running:'Assigned', ready:'Ready', pending:'Waiting on dependencies', done:'Accepted', unknown:'Unknown', clean:'Clean at capture', dirty:'Dirty at capture' }
const stateText = (s: string) => states[s] ?? s
const time = (value?: string) => value ? new Date(value).toLocaleString() : 'Not recorded'
function State({value}:{value:string}) {
  return <span className={'state state-'+value}>{stateText(value)}</span>
}
function Evidence({item}:{item:EvidenceView}) {
  return <div className="evidence">
    <div className="line wrap"><strong>{item.kind==='claim'?'Reported claim':'Synthetic '+item.kind}</strong><span className={'verdict verdict-'+item.result}>{item.result==='pass'?(item.kind==='claim'?'Pass reported':'Synthetic check passed'):item.result==='fail'?'Failure recorded':'Unknown'}</span></div>
    <p>{item.reference}</p><p className="muted micro">Producer: {item.producer} · Recorded by: {item.by}</p>
    <p className="muted micro">{item.environment}</p>
    <details className="technical"><summary>Evidence identifiers</summary><dl><dt>Source fingerprint</dt><dd className="mono">{item.source}</dd><dt>Artifact digest</dt><dd className="mono">{item.artifact}</dd></dl></details>
  </div>
}
type Submit = (action:Action)=>Promise<boolean>
type DraftTask={title:string; criteria:string; needs:number[]; approval:boolean}
type Draft={outcome:string;exclusions:string;tasks:DraftTask[]}
const blank=():Draft=>({outcome:'',exclusions:'Disposable fixtures only. No external execution or publication.',tasks:[{title:'',criteria:'',needs:[],approval:false}]})
function PlanEditor({project,draft,change,submit,busy,close}:{project:ProjectView;draft:Draft;change:(d:Draft)=>void;submit:Submit;busy:boolean;close:()=>void}) {
  const first=useRef<HTMLInputElement>(null)
  const [validation,setValidation]=useState('')
  useEffect(()=>{first.current?.focus()},[])
  const taskChange=(i:number,update:Partial<DraftTask>)=>change({...draft,tasks:draft.tasks.map((t,k)=>k===i?{...t,...update}:t)})
  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setValidation('')
    const tasks=draft.tasks.map(t=>({...t,criteria:t.criteria.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)}))
    if(!draft.outcome.trim()||!draft.exclusions.trim()||tasks.some(t=>!t.title.trim()||!t.criteria.length||t.criteria.length>6||t.criteria.some(c=>c.length>500))){
      setValidation('Enter an outcome, exclusions, task titles and one to six criteria per task.');return
    }
    if(await submit({kind:'plan',project:project.id,expected:project.version,outcome:draft.outcome,exclusions:draft.exclusions,tasks})){
      change(blank());close()
    }
  }
  return <section className="panel editor" aria-labelledby="editor-title">
    <div className="line wrap"><h3 id="editor-title">New objective</h3><button type="button" className="secondary" onClick={close} disabled={busy}>Close editor</button></div>
    <p className="muted">Define the outcome and evidence before starting. Saved plans are immutable local records; create a new objective rather than silently rewriting history.</p>
    <form onSubmit={save}>
      <label htmlFor="outcome">Expected outcome</label><input ref={first} id="outcome" value={draft.outcome} onChange={e=>change({...draft,outcome:e.target.value})} required maxLength={500} disabled={busy}/>
      <label htmlFor="exclusions">Scope and exclusions</label><textarea id="exclusions" value={draft.exclusions} onChange={e=>change({...draft,exclusions:e.target.value})} required maxLength={500} rows={3} disabled={busy}/>
      {draft.tasks.map((t,i)=><fieldset key={i} disabled={busy}><legend>Task {i+1}</legend>
        <label htmlFor={'title-'+i}>Task {i+1} title</label><input id={'title-'+i} value={t.title} onChange={e=>taskChange(i,{title:e.target.value})} required maxLength={500}/>
        <label htmlFor={'criteria-'+i}>Task {i+1} acceptance criteria</label><textarea id={'criteria-'+i} value={t.criteria} onChange={e=>taskChange(i,{criteria:e.target.value})} required rows={3} maxLength={3005} aria-describedby={'criteria-help-'+i}/>
        <p className="micro muted" id={'criteria-help-'+i}>One criterion per line. Up to six.</p>
        {i>0&&<div className="dependency"><span className="field-label">Prerequisites</span>{draft.tasks.slice(0,i).map((earlier,k)=><label className="check-label" key={k}><input type="checkbox" checked={t.needs.includes(k)} onChange={e=>taskChange(i,{needs:e.target.checked?[...t.needs,k]:t.needs.filter(n=>n!==k)})}/>Task {k+1}: {earlier.title||'Untitled'}</label>)}</div>}
        <label className="check-label"><input type="checkbox" checked={t.approval} onChange={e=>taskChange(i,{approval:e.target.checked})}/>Requires founder approval</label>
      </fieldset>)}
      {validation&&<p className="error" role="alert">{validation}</p>}
      <div className="line wrap"><div className="actions"><button type="button" className="secondary" disabled={busy||draft.tasks.length>=6} onClick={()=>change({...draft,tasks:[...draft.tasks,{title:'',criteria:'',needs:[],approval:false}]})}>Add task</button>{draft.tasks.length>1&&<button type="button" className="quiet" disabled={busy} onClick={()=>change({...draft,tasks:draft.tasks.slice(0,-1)})}>Remove last task</button>}</div><button type="submit" disabled={busy}>Save objective</button></div>
    </form>
  </section>
}
function TaskPanel({project,objective,task,busy,submit:onSubmit}:{project:ProjectView;objective:ObjectiveView;task:TaskView;busy:boolean;submit:Submit}) {
  const heading=useRef<HTMLHeadingElement>(null)
  const submit:Submit=async action=>{const focused=document.activeElement;const ok=await onSubmit(action);requestAnimationFrame(()=>{if(focused&&(!focused.isConnected||document.activeElement===document.body))heading.current?.focus()});return ok}
  const [reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[summary,setSummary]=useState('')
  const [criterion,setCriterion]=useState(task.criteria[0]?.id??''),[reference,setReference]=useState(''),[result,setResult]=useState<'pass'|'fail'|'unknown'>('unknown')
  const disabled=busy||project.access==='revoked'
  const base={project:project.id,expected:project.version,objective:objective.id,task:task.id}
  const independent=task.criteria.every(c=>c.verdict==='pass')
  async function decide(decision:'accept'|'reject'|'reopen'){if(await submit({...base,kind:'decide',decision,reason})){setReason('');setConfirmed(false)}}
  async function reconcile(kind:'approve'|'reconcile'){if(await submit({...base,kind,confirmed:true,reason})){setReason('');setConfirmed(false)}}
  return <section className="panel task-detail" aria-labelledby="task-title">
    <div className="line wrap"><h3 id="task-title" ref={heading} tabIndex={-1}>{task.title}</h3><State value={task.state}/></div>
    <p className="task-reason">{task.reason}</p>
    {task.uncertain&&<p className="callout warning">{task.uncertain}</p>}
    {task.owner&&<p className="micro muted">Recorded owner: {task.owner}</p>}
    {task.needs.length>0&&<p className="micro muted">Requires: {task.needs.map(n=>objective.tasks.find(t=>t.id===n)?.title??n).join('; ')}</p>}
    {task.summary&&<div className="result"><span className="eyebrow">Attached synthetic result</span><p>{task.summary}</p></div>}
    <h4>Acceptance criteria</h4>
    {task.criteria.map(c=><div className="criterion" key={c.id}>
      <div className="line wrap"><strong>{c.description}</strong><span className={'verdict verdict-'+c.verdict}>{c.verdict==='pass'?'Supported':c.verdict==='fail'?'Failed / conflicting':'Unverified'}</span></div>
      {c.evidence.length?c.evidence.map(e=><Evidence key={e.id} item={e}/>):<p className="micro muted">No evidence attached. This criterion cannot pass.</p>}
    </div>)}
    {project.access==='revoked'?<p className="callout warning">Access revoked. Recorded history is read-only.</p>:<>
    {task.state==='ready'&&<div className="actions action-area"><button disabled={disabled} onClick={()=>void submit({...base,kind:'claim'})}>Record local assignment</button><p className="micro muted">This records ownership only. It does not launch an agent.</p></div>}
    {(task.uncertain||task.state==='awaiting_approval')&&<div className="action-area">
      <label htmlFor="decision-reason">{task.uncertain?'Reconciliation note':'Approval reason'}</label><textarea id="decision-reason" value={reason} onChange={e=>setReason(e.target.value)} rows={2} maxLength={500} disabled={disabled}/>
      <label className="check-label"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={disabled}/>{task.uncertain?'I confirm this synthetic assignment has no outstanding external action.':'I approve this local fixture task only.'}</label>
      <button disabled={disabled||!confirmed||!reason.trim()} onClick={()=>void reconcile(task.uncertain?'reconcile':'approve')}>{task.uncertain?'Reconcile interruption':'Record approval'}</button>
    </div>}
    {task.state==='running'&&task.owner==='founder'&&<div className="action-area">
      <label htmlFor="result-summary">Synthetic result summary</label><textarea id="result-summary" value={summary} onChange={e=>setSummary(e.target.value)} rows={2} maxLength={500} disabled={disabled}/>
      <button disabled={disabled||!summary.trim()} onClick={async()=>{if(await submit({...base,kind:'submit',summary}))setSummary('')}}>Attach reported result</button>
      <label htmlFor="interrupt-note">Interruption note</label><input id="interrupt-note" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} disabled={disabled}/>
      <button className="secondary" disabled={disabled||!reason.trim()} onClick={async()=>{if(await submit({...base,kind:'interrupt',reason}))setReason('')}}>Record interruption</button>
    </div>}
    {task.state==='in_review'&&<div className="action-area">
      <details className="report"><summary>Attach a reported claim</summary>
        <p className="micro muted">A founder report is not independent evidence and cannot satisfy a missing verification gate.</p>
        <label htmlFor="report-criterion">Criterion</label><select id="report-criterion" value={criterion} onChange={e=>setCriterion(e.target.value)} disabled={disabled}>{task.criteria.map(c=><option key={c.id} value={c.id}>{c.description}</option>)}</select>
        <label htmlFor="claim-result">Reported result</label><select id="claim-result" value={result} onChange={e=>setResult(e.target.value as typeof result)} disabled={disabled}><option value="unknown">Unknown</option><option value="pass">Reported pass</option><option value="fail">Reported failure</option></select>
        <label htmlFor="claim-reference">Claim note</label><textarea id="claim-reference" value={reference} onChange={e=>setReference(e.target.value)} maxLength={500} rows={2} disabled={disabled}/>
        <button className="secondary" disabled={disabled||!reference.trim()} onClick={async()=>{if(await submit({...base,kind:'report',criterion,reference,result}))setReference('')}}>Record claim</button>
      </details>
      <label htmlFor="review-reason">Review decision reason</label><textarea id="review-reason" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} rows={2} disabled={disabled}/>
      {!independent&&<p className="micro muted">Acceptance is blocked until every criterion has independent supporting evidence.</p>}
      <div className="actions"><button disabled={disabled||!independent||!reason.trim()} onClick={()=>void decide('accept')}>Accept evidence</button><button className="secondary" disabled={disabled||!reason.trim()} onClick={()=>void decide('reject')}>Reject result</button></div>
    </div>}
    {task.state==='done'&&<div className="action-area">
      <label htmlFor="reopen-reason">Reason to reopen</label><textarea id="reopen-reason" value={reason} onChange={e=>setReason(e.target.value)} rows={2} maxLength={500} disabled={disabled}/>
      <button className="secondary" disabled={disabled||!reason.trim()} onClick={()=>void decide('reopen')}>Reopen review</button>
    </div>}
    </>}
  </section>
}

export function Portfolio({view,busy,submit,handoffRequest}:{view:WorkspaceData;busy:boolean;submit:Submit;handoffRequest:HandoffRequest}) {
  const [selected,setSelected]=useState<string>(''),[filter,setFilter]=useState('all')
  const [objectives,setObjectives]=useState<Record<string,string>>({}),[tasks,setTasks]=useState<Record<string,string>>({})
  const [drafts,setDrafts]=useState<Record<string,Draft>>({}),[edit,setEdit]=useState<string>('')
  const [revoke,setRevoke]=useState(false)
  const trigger=useRef<HTMLButtonElement>(null)
  const filtered=view.projects.filter(p=>filter==='all'||(filter==='attention'?['blocked','awaiting_approval','in_review','running','pending'].includes(p.next.state):p.next.state===filter))
  const project=filtered.find(p=>p.id===selected)??filtered[0]
  const objective=project?(project.objectives.find(o=>o.id===objectives[project.id])??project.objectives.find(o=>o.id===project.next.objective)??project.objectives[0]):undefined
  const task=project&&objective?(objective.tasks.find(t=>t.id===tasks[project.id+'/'+objective.id])??objective.tasks.find(t=>t.id===project.next.task)??objective.tasks[0]):undefined
  const attention=view.projects.filter(p=>['blocked','awaiting_approval','in_review','running','pending'].includes(p.next.state)).length
  const count=view.projects.flatMap(p=>p.objectives.flatMap(o=>o.tasks))
  function closeEditor(){setEdit('');requestAnimationFrame(()=>trigger.current?.focus())}
  const submitTask:Submit=a=>{if('objective' in a){setObjectives(old=>({...old,[a.project]:a.objective}));setTasks(old=>({...old,[a.project+'/'+a.objective]:a.task}))}return submit(a)}
  return <div className="workspace">
    <div className="hero"><div><span className="eyebrow">LOCAL WORKSPACE / PERSONAL CONTINUITY</span><h1>Project portfolio</h1><p>Know what is verified, what needs attention, and what can safely happen next.</p></div><span className="scope"><span className="scope-dot" aria-hidden="true"/>Disposable fixtures only</span></div>
    <div className="metrics" aria-label="Portfolio summary">
      <div><span>Projects</span><b>{view.projects.length}</b><small>Local sample worktrees</small></div>
      <div><span>Need attention</span><b>{attention}</b><small>Based on recorded next action</small></div>
      <div><span>Accepted tasks</span><b>{count.filter(t=>t.state==='done').length}<small> / {count.length}</small></b><small>Not an activity score</small></div>
    </div>
    <p className="scope-note">Training workspace. Use synthetic text only. Records persist across page reloads within this process; ending the session removes its disposable data. No real repositories or external agents. Only explicitly reviewed fixture handoffs may be exported.</p>
    <div className="portfolio-layout">
      <aside className="project-rail" aria-label="Projects">
        <div className="line"><h2>Projects</h2><span className="micro muted">{filtered.length} shown</span></div>
        <label htmlFor="filter">Filter by next action</label><select id="filter" value={filter} onChange={e=>{setFilter(e.target.value);setRevoke(false)}}><option value="all">All projects</option><option value="attention">Needs attention</option><option value="ready">Ready</option><option value="done">Accepted</option></select>
        <div className="project-list">{filtered.map(p=><button key={p.id} type="button" className={'project-card '+(project?.id===p.id?'selected':'')} aria-pressed={project?.id===p.id} onClick={()=>{setSelected(p.id);setRevoke(false)}}>
          <span className="line"><strong>{p.name}</strong><span className="priority">P{p.priority}</span></span><State value={p.next.state}/><span className="project-next">{p.next.label}</span><span className="micro muted">Checkpoint {p.version} · {p.access==='revoked'?'Access revoked':stateText(p.source?.state??'unknown')}</span>
        </button>)}</div>
        {!filtered.length&&<p className="empty">No projects match this filter.</p>}
      </aside>
      {project?<div className="project-content">
        <section className="panel project-overview" aria-labelledby="project-title">
          <div className="line wrap"><div><span className="eyebrow">SELECTED PROJECT</span><h2 id="project-title">{project.name}</h2></div><State value={project.next.state}/></div>
          <div className="next-action"><span className="eyebrow">{project.access==='revoked'?'ACCESS STATUS':'NEXT PERMITTED ACTION'}</span><p>{project.next.label}</p></div>
          <div className="metadata"><div><span>Checkpoint</span><strong>{project.version}</strong></div><div><span>Last source record</span><strong>{time(project.capturedAt)}</strong></div><div><span>Repository state</span><strong>{project.access==='revoked'?'Revoked':stateText(project.source?.state??'unknown')}</strong></div></div>
          <p className="micro muted">{project.access==='revoked'?'Source identifiers are historical. Refresh is unavailable after access revocation.':'The source state describes the last recorded observation or access change, not a live guarantee. Refresh before relying on it.'}</p>
          <div className="line wrap controls"><div className="priority-control"><label htmlFor="priority">Project priority</label><select id="priority" value={project.priority} disabled={busy||project.access==='revoked'} onChange={e=>void submit({kind:'priority',project:project.id,expected:project.version,priority:Number(e.target.value)})}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}{n===1?' — highest':n===5?' — lowest':''}</option>)}</select></div><div className="actions"><button className="secondary" disabled={busy||project.access==='revoked'} onClick={()=>void submit({kind:'refresh',project:project.id,expected:project.version})}>Refresh evidence</button><button ref={trigger} disabled={busy||project.access==='revoked'} onClick={()=>setEdit(project.id)}>New objective</button></div></div>
          <details className="technical"><summary>Source and access details</summary>{project.source&&<dl><dt>Branch</dt><dd>{project.source.branch}</dd><dt>Last known HEAD</dt><dd className="mono">{project.source.head}</dd><dt>Last known fingerprint</dt><dd className="mono">{project.source.fingerprint}</dd></dl>}<p className="micro muted">Synthetic access only. Revocation prevents future captures and local actions for this fixture.</p>
            {project.access==='available'&&<><label className="check-label"><input type="checkbox" checked={revoke} onChange={e=>setRevoke(e.target.checked)} disabled={busy}/>Confirm revocation for this fixture</label><button className="secondary danger" disabled={busy||!revoke} onClick={async()=>{if(await submit({kind:'revoke',project:project.id,expected:project.version,confirmed:true}))setRevoke(false)}}>Revoke fixture access</button></>}
          </details>
        </section>
        <HandoffPanel key={project.id+':'+project.version+':'+project.access} project={project} busy={busy} request={handoffRequest}/>
        {edit===project.id&&project.access==='available'&&<PlanEditor project={project} draft={drafts[project.id]??blank()} change={d=>setDrafts(old=>({...old,[project.id]:d}))} submit={submit} busy={busy} close={closeEditor}/>}
        {objective?<section className="panel objective" aria-labelledby="objective-title">
          <span className="eyebrow">OBJECTIVE & TASKS</span><h3 id="objective-title">{objective.outcome}</h3>
          <label htmlFor="objective-select">Saved objective</label><select id="objective-select" value={objective.id} onChange={e=>setObjectives(old=>({...old,[project.id]:e.target.value}))}>{project.objectives.map(o=><option value={o.id} key={o.id}>{o.outcome}</option>)}</select>
          <p className="micro muted">Quality standard: {objective.standard}</p><p className="exclusions">{objective.exclusions}</p>
          <div className="task-list">{objective.tasks.map((t,i)=><button key={t.id} type="button" className={'task-row '+(task?.id===t.id?'selected':'')} aria-pressed={task?.id===t.id} onClick={()=>setTasks(old=>({...old,[project.id+'/'+objective.id]:t.id}))}><span className="task-number">{String(i+1).padStart(2,'0')}</span><span className="task-copy"><strong>{t.title}</strong><span className="micro muted">{t.reason}</span></span><State value={t.state}/></button>)}</div>
        </section>:<section className="panel empty"><h3>No objectives yet</h3><p>Define an expected outcome before recording tasks.</p></section>}
        {objective&&task&&<TaskPanel key={project.id+'/'+objective.id+'/'+task.id} project={project} objective={objective} task={task} busy={busy} submit={submitTask}/>}
        <section className="panel history" aria-labelledby="history-title"><h3 id="history-title">Checkpoint history</h3><p className="muted micro">Past decisions are historical, not current verification.</p>
          <details><summary>Inspect {project.history.length} recorded revisions</summary><ol>{project.history.map(h=><li key={h.version}><div className="line wrap"><strong>v{h.version} · {h.label}</strong><time dateTime={h.at} className="micro muted">{time(h.at)}</time></div>{h.task&&<p className="micro muted">Task: {h.task}</p>}{h.reason&&<p>{h.reason}</p>}{h.accepted&&<details className="technical"><summary>Historical accepted evidence</summary>{h.accepted.map((c,i)=><div key={i}><strong>{c.criterion} · {c.verdict}</strong>{c.evidence.map(e=><Evidence key={e.id} item={e}/>)}</div>)}</details>}</li>)}</ol></details>
        </section>
      </div>:<section className="panel empty"><h2>No matching projects</h2><p>Choose another filter to inspect a recorded objective.</p><button className="secondary" onClick={()=>setFilter('all')}>Show all projects</button></section>}
    </div>
  </div>
}
