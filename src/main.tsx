import {createRoot} from 'react-dom/client'
import {useState,useEffect} from 'react'
import './style.css'

const key=location.hash.slice(1)
history.replaceState(null,'','/')
let csrf=sessionStorage.getItem('csrf')||''
async function post(path:string,launch=''){
  const response=await fetch('/'+path,{method:'POST',headers:launch?{'X-Launch':launch}:{'X-CSRF':csrf}})
  if(!response.ok)throw Error(response.status===403?'Restart Collective and open the new private link.':'Could not run checks. Try again.')
  return response.json()
}
const rows=[
  ['Local storage','Roll back a temporary SQLite transaction.','Check that the supported Node runtime is installed.'],
  ['Repository access','Read two disposable Git projects without changing them.','Check Git on PATH and temporary directory access.'],
  ['Agent connection','Open an MCP session with no tools enabled.','Check the local dependencies and process permissions.']
]
type Result={checks:boolean[],node:string,platform:string}
function App(){
  const [result,setResult]=useState<Result>(),[busy,setBusy]=useState(true),[error,setError]=useState(''),[ended,setEnded]=useState(false)
  async function run(launch=''){
    setBusy(true);setError('');setResult(undefined)
    try{
      if(launch){csrf=(await post('session',launch)).csrf;sessionStorage.setItem('csrf',csrf)}
      setResult(await post('check'))
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  useEffect(()=>{void run(key)},[])
  async function end(){
    try{await post('end');sessionStorage.clear();setEnded(true)}
    catch{setError('Stop the local process with Ctrl+C to end the session.')}
  }
  const count=result?.checks.filter(Boolean).length??0
  return <>
    <header><strong><i aria-hidden="true"/>Collective</strong>{!ended&&<button className="exit" disabled={busy} onClick={end}>End session</button>}</header>
    <main>
    <small>Local diagnostics</small>
    <h1 aria-live="polite">{ended?'Session ended.':busy?'Checking your setup…':error?'Checks unavailable.':count===3?'All checks passed.':'Your setup needs attention.'}</h1>
    {ended?<p>Stop the local process with Ctrl+C.</p>:<>
    <p>{error||'These checks use temporary data. Your own projects stay untouched.'}</p>
    <section aria-label="Runtime checks">{rows.map(([title,note,tip],i)=>{
      const status=result?.checks[i]
      return <article key={title}><div><h2>{title}</h2><p>{status===false?tip:note}</p></div>
      <b className={status===false?'fail':status?'ok':''}>{busy?'Checking':status===false?'Failed':status?'Passed':'Not run'}</b></article>
    })}</section>
    <footer><span>{result?'Node '+result.node+'  ·  '+result.platform:'Local session'}</span><button disabled={busy} onClick={()=>void run()}>Run again</button></footer>
    </>}
    </main>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
