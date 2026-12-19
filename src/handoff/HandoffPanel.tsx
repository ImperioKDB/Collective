import { useEffect, useRef, useState } from 'react'
import type { ProjectView } from '../portfolio/contracts.ts'
import type { BrowserReply, Preview, Grant } from './contracts.ts'

export type HandoffRequest = (operation: 'preview' | 'export' | 'grant' | 'revoke', body?: unknown) => Promise<BrowserReply | undefined>
export function HandoffPanel({ project, busy, request }: { project:ProjectView; busy:boolean; request:HandoffRequest }) {
  const [preview,setPreview]=useState<Preview>()
  const [grant,setGrant]=useState<Grant>()
  const [reviewed,setReviewed]=useState(false),[mcpApproved,setMcpApproved]=useState(false)
  const [reveal,setReveal]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('')
  const heading=useRef<HTMLHeadingElement>(null)
  const available=project.access==='available'
  useEffect(()=>{
    if(!preview)return
    const timer=setTimeout(()=>{
      setPreview(undefined);setGrant(undefined);setReviewed(false);setMcpApproved(false);setReveal(false)
      setNotice('Preview expired. Prepare a new preview before sharing.')
    },Math.max(0,preview.expiresAt-Date.now()))
    return ()=>clearTimeout(timer)
  },[preview])
  useEffect(()=>{
    if(!grant)return
    const timer=setTimeout(()=>{
      setGrant(undefined);setReveal(false);setMcpApproved(false)
      setNotice('Local MCP grant expired. No further reads are authorized.')
    },Math.max(0,grant.expiresAt-Date.now()))
    return ()=>clearTimeout(timer)
  },[grant])
  async function prepare(){
    setError('');setNotice('');setPreview(undefined);setGrant(undefined)
    setReviewed(false);setMcpApproved(false);setReveal(false)
    const result=await request('preview',{project:project.id,expected:project.version})
    if(result?.ok&&'preview' in result){
      setPreview(result.preview);setNotice('Preview prepared. No data sent to a recipient.')
      requestAnimationFrame(()=>heading.current?.focus())
    }else if(result&&!result.ok)setError(result.message)
  }
  async function share(kind:'export'|'grant'){
    if(!preview||!reviewed||(kind==='grant'&&!mcpApproved))return
    setError('');setNotice('')
    const result=await request(kind,{previewId:preview.previewId,confirmed:true})
    if(result&&!result.ok){
      setError(result.message);setPreview(undefined);setGrant(undefined);setReviewed(false);setMcpApproved(false);setReveal(false)
      return
    }
    if(result?.ok&&'markdown' in result){
      const url=URL.createObjectURL(new Blob([result.markdown],{type:'text/markdown;charset=utf-8'}))
      const link=document.createElement('a')
      link.href=url;link.download=result.filename
      document.body.append(link);link.click();link.remove()
      setTimeout(()=>URL.revokeObjectURL(url),1000)
      setNotice('Markdown prepared for local download. Already saved files cannot be recalled.')
    }else if(result?.ok&&'grant' in result){
      setGrant(result.grant);setReveal(false);setNotice('Read-only local grant issued. No client was launched or connected automatically.')
    }
  }
  async function revoke(){
    setError('');setNotice('')
    const result=await request('revoke')
    if(result?.ok&&'revoked' in result){
      setGrant(undefined);setReveal(false);setMcpApproved(false);setNotice('MCP grant revoked. Markdown preview remains available until expiry.')
    }else if(result&&!result.ok)setError(result.message)
  }
  return <section className="panel handoff-panel" aria-labelledby="handoff-title">
    <div className="line wrap"><div><span className="eyebrow">PORTABLE CONTINUITY</span><h3 id="handoff-title">Project handoff</h3></div><span className="state">Read-only</span></div>
    <p className="muted">Preview the exact permitted facts for this fixture before choosing Markdown or optional local MCP. Arbitrary local text, raw evidence and credentials are withheld.</p>
    <div className="actions">
      <button className="secondary" disabled={busy||!available} onClick={()=>void prepare()}>Prepare handoff preview</button>
      <button className="quiet" disabled={busy} onClick={()=>void revoke()}>Revoke local MCP grant</button>
    </div>
    <p className="micro muted">A new preview replaces the previous grant. A grant may remain active while you navigate; revoke it here or end the session. It expires automatically within two minutes.</p>
    {!available&&<p className="callout warning">Fixture access is revoked. No new handoff can be prepared.</p>}
    <div role="status" aria-live="polite">{notice&&<p className="notice">{notice}</p>}</div>
    {error&&<p className="error" role="alert">{error}</p>}
    {preview&&<div className="handoff-preview">
      <h4 ref={heading} tabIndex={-1}>Recipient preview</h4>
      <div className="line wrap"><span className="micro muted">{preview.projection.checkpointId} · expires {new Date(preview.expiresAt).toLocaleTimeString()}</span><span className={'state '+(preview.projection.freshness==='match'?'state-clean':'state-unknown')}>{preview.projection.freshness==='match'?'Source matched at check':preview.projection.freshness==='changed'?'Source changed':'Source unknown'}</span></div>
      <p className="callout warning">{preview.projection.nextAction}</p>
      <label htmlFor="handoff-markdown">Exact Markdown file and canonical MCP data</label>
      <textarea id="handoff-markdown" className="mono handoff-data" readOnly value={preview.markdown} rows={12}/>
      <p className="micro muted">MCP returns the versioned JSON data shown in this file. A new source or checkpoint requires a new preview. Exported files cannot be recalled. A receiving client might forward data to a provider; no remote transfer is authorized here.</p>
      <label className="check-label"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)} disabled={busy}/>I reviewed the exact permitted fixture data.</label>
      <button disabled={busy||!reviewed} onClick={()=>void share('export')}>Download Markdown</button>
      <label className="check-label"><input type="checkbox" checked={mcpApproved} onChange={e=>setMcpApproved(e.target.checked)} disabled={busy||!reviewed}/>I authorize a local synthetic MCP client to read this checkpoint for up to two minutes.</label>
      <button className="secondary" disabled={busy||!reviewed||!mcpApproved} onClick={()=>void share('grant')}>Issue local MCP grant</button>
    </div>}
    {grant&&<div className="handoff-preview">
      <h4>Local MCP grant</h4><p className="micro muted">Single checkpoint: {grant.checkpointId}. Expires {new Date(grant.expiresAt).toLocaleTimeString()}. Do not share the credential, paste it into chat, or persist it in client settings.</p>
      <label htmlFor="mcp-origin">Loopback origin</label><input id="mcp-origin" readOnly value={grant.origin}/>
      <label htmlFor="mcp-token">Temporary grant credential</label><input id="mcp-token" type={reveal?'text':'password'} autoComplete="off" spellCheck={false} readOnly value={grant.token}/>
      <label className="check-label"><input type="checkbox" checked={reveal} onChange={e=>setReveal(e.target.checked)}/>Reveal credential locally</label>
      <p className="micro muted">Use the documented local stdio adapter only with an approved synthetic client. No real AI provider connection is configured.</p>
    </div>}
  </section>
}
