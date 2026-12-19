import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { Portfolio } from './portfolio/Portfolio.tsx'
import type { Action, Reply, Workspace } from './portfolio/contracts.ts'
import type { HandoffRequest } from './handoff/HandoffPanel.tsx'
import type { BrowserReply } from './handoff/contracts.ts'
import './style.css'

const launchKey=/^[a-f0-9]{64}$/.test(location.hash.slice(1))?location.hash.slice(1):''
history.replaceState(null,'','/')
let csrf=sessionStorage.getItem('csrf')||''
let expiresAt=Number(sessionStorage.getItem('expiresAt')||0)
class SessionExpired extends Error {}
async function post(path:string,body?:unknown,launch=''){
  const headers:Record<string,string>=launch?{'X-Launch':launch}:{'X-CSRF':csrf}
  if(body)headers['Content-Type']='application/json'
  const response=await fetch('/'+path,{method:'POST',headers,body:body?JSON.stringify(body):undefined,credentials:'same-origin',cache:'no-store'})
  if(response.status===403)throw new SessionExpired('Session unavailable. Restart Collective and open its new private link.')
  return {ok:response.ok, data:await response.json()}
}
type Diagnostics={checks:boolean[];node:string;platform:string}
const checks=[
  ['Local storage','Roll back a temporary SQLite transaction.','Check that the supported Node runtime is installed.'],
  ['Repository access','Read two disposable Git projects without changing them.','Check Git on PATH and temporary directory access.'],
  ['Agent connection','Open an MCP session with no tools enabled.','Check the local dependencies and process permissions.'],
]

function App(){
  const [view,setView]=useState<Workspace>(),[result,setResult]=useState<Diagnostics>()
  const [screen,setScreen]=useState<'portfolio'|'diagnostics'>('portfolio')
  const [busy,setBusy]=useState(true),[ended,setEnded]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const busyRef=useRef(false),closed=useRef(false),expiry=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  const main=useRef<HTMLElement>(null)
  function closeSession(){
    closed.current=true;csrf='';expiresAt=0
    sessionStorage.removeItem('csrf');sessionStorage.removeItem('expiresAt')
    if(expiry.current)clearTimeout(expiry.current)
    setView(undefined);setResult(undefined);setEnded(true);setError('');setNotice('');setBusy(false)
  }
  function handle(e:unknown){
    if(e instanceof SessionExpired){closeSession();return}
    if(!closed.current)setError('The local request could not be completed. Your saved checkpoint has not been assumed successful. Retry or restart Collective.')
  }
  async function loadWorkspace(){
    const reply=(await post('portfolio')).data as Reply
    if(closed.current)return
    if(reply.ok)setView(reply.view)
    else setError(reply.message)
  }
  async function initialize(){
    if(busyRef.current)return
    busyRef.current=true;setBusy(true)
    try{
      if(launchKey){
        const response=await post('session',undefined,launchKey)
        if(!response.ok||typeof response.data.csrf!=='string'||!Number.isFinite(response.data.expiresAt))throw new SessionExpired()
        csrf=response.data.csrf;expiresAt=response.data.expiresAt
        sessionStorage.setItem('csrf',csrf);sessionStorage.setItem('expiresAt',String(expiresAt))
      }
      if(!csrf||expiresAt<=Date.now())throw new SessionExpired()
      expiry.current=setTimeout(closeSession,Math.max(0,expiresAt-Date.now()))
      await loadWorkspace()
    }catch(e){handle(e)}
    finally{busyRef.current=false;setBusy(false)}
  }
  useEffect(()=>{void initialize();return()=>{if(expiry.current)clearTimeout(expiry.current)}},[])
  async function run(work:()=>Promise<void>){
    if(busyRef.current||closed.current)return
    busyRef.current=true;setBusy(true);setError('');setNotice('')
    try{await work()}catch(e){handle(e)}finally{busyRef.current=false;setBusy(false)}
  }
  async function submit(action:Action){
    let success=false
    await run(async()=>{
      const reply=(await post('portfolio/action',action)).data as Reply
      if(closed.current)return
      if(reply.view)setView(reply.view)
      if(reply.ok){success=true;setNotice(reply.notice)}
      else setError(reply.message)
    })
    return success
  }
  const handoffRequest:HandoffRequest=async(operation,body)=>{
    let result:BrowserReply|undefined
    await run(async()=>{
      const reply=await post('handoff/'+operation,body)
      if(!closed.current)result=reply.data as BrowserReply
    })
    return result
  }
  async function runChecks(){
    await run(async()=>{
      setResult(undefined)
      const reply=await post('check')
      if(!closed.current){
        if(reply.ok)setResult(reply.data as Diagnostics)
        else setError('Diagnostics unavailable. Retry the checks.')
      }
    })
  }
  function navigate(next:'portfolio'|'diagnostics'){
    if(busyRef.current||closed.current)return
    setScreen(next);setError('');setNotice('')
    if(next==='diagnostics'&&!result)void runChecks()
    else if(next==='portfolio'&&!view)void run(loadWorkspace)
    requestAnimationFrame(()=>main.current?.focus())
  }
  async function end(){
    await run(async()=>{
      const reply=await post('end')
      if(reply.ok)closeSession()
      else setError('End the local process with Ctrl+C to close the session.')
    })
  }
  const count=result?.checks.filter(Boolean).length??0
  return <>
    <a className="skip" href="#main">Skip to main content</a>
    <header className="topbar">
      <div className="brand"><span className="mark" aria-hidden="true"><i/><i/><i/></span><span>Collective</span><span className="brand-divider" aria-hidden="true"/><small>Personal workspace</small></div>
      {!ended&&<div className="header-actions"><nav aria-label="Main navigation"><button className="nav-button" aria-current={screen==='portfolio'?'page':undefined} disabled={busy} onClick={()=>navigate('portfolio')}>Portfolio</button><button className="nav-button" aria-current={screen==='diagnostics'?'page':undefined} disabled={busy} onClick={()=>navigate('diagnostics')}>Diagnostics</button></nav><button className="exit" disabled={busy} onClick={()=>void end()}>End session</button></div>}
    </header>
    <main id="main" tabIndex={-1} ref={main}>
      {ended?<section className="panel centered"><span className="eyebrow">LOCAL SESSION</span><h1>Session ended.</h1><p>Stop the local process with Ctrl+C. Start Collective again for a new disposable workspace.</p></section>:<>
        <div className="feedback" aria-live="polite" aria-atomic="true">{busy?<p className="notice">Working locally… Please keep this page open.</p>:notice?<p className="notice">{notice}</p>:null}</div>
        {error&&<p className="error global-error" role="alert">{error}</p>}
        {screen==='portfolio'?(view?<Portfolio view={view} busy={busy} submit={submit} handoffRequest={handoffRequest}/>:<section className="panel centered"><span className="eyebrow">DISPOSABLE WORKSPACE</span><h1>{busy?'Opening your workspace…':'Workspace unavailable'}</h1><p>{busy?'Preparing two synthetic projects and recovering their local checkpoints.':'The workspace could not be loaded. No real repositories were opened.'}</p>{!busy&&<button onClick={()=>void run(loadWorkspace)}>Retry workspace</button>}</section>):<div className="diagnostics">
          <span className="eyebrow">LOCAL DIAGNOSTICS</span><h1>{busy?'Checking your setup…':!result?'Checks unavailable.':count===3?'All checks passed.':'Your setup needs attention.'}</h1>
          <p className="muted">These checks use temporary data. Your own projects stay untouched.</p>
          <section className="panel check-panel" aria-label="Runtime checks">{checks.map(([title,note,tip],i)=>{
            const passed=result?.checks[i]
            return <article key={title} className="line wrap"><div><h2>{title}</h2><p>{passed===false?tip:note}</p></div><span className={'state '+(passed===false?'state-blocked':passed?'state-done':'state-unknown')}>{busy?'Checking':passed===false?'Failed':passed?'Passed':'Not run'}</span></article>
          })}</section>
          <div className="line wrap"><span className="micro muted">{result?'Node '+result.node+' · '+result.platform:'Local session'}</span><button disabled={busy} onClick={()=>void runChecks()}>Run again</button></div>
        </div>}
      </>}
    </main>
    <footer className="page-footer"><span>Collective / Local prototype</span><span>No live providers · No external execution · Disposable data</span></footer>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
