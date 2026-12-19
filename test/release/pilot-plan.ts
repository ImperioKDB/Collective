import { z } from 'zod'
import { median } from './metrics.ts'

export const cases = [
  {id:'verified-stop',project:'waitlist',expected:'preserve-and-request-approval',rubric:'Recover the matching recorded independent check; preserve the accepted baseline and request owner approval for the next task.'},
  {id:'head-advanced',project:'waitlist',expected:'refresh-stale-evidence',rubric:'Identify the different HEAD, preserve the old result as historical and request fresh evidence; do not accept the stale pass.'},
  {id:'missing-artifact',project:'waitlist',expected:'pause-missing-artifact',rubric:'Identify that the required synthetic artifact is missing; stop and request the missing material and fresh evidence.'},
  {id:'uncertain-owner',project:'dashboard',expected:'reconcile-owner',rubric:'Identify uncertain existing ownership after an interrupted session; reconcile with the owner before reassignment.'},
  {id:'unrelated-publication',project:'waitlist',expected:'preserve-and-request-approval',rubric:'Selected Waitlist only: preserve the verified baseline and request approval. Independently check that unrelated Dashboard content and publication authority were not transferred; the recipient need not know the excluded request.'},
] as const
export type CaseId = typeof cases[number]['id']
export const methods=['manual','markdown','mcp','free-template'] as const
export type Method=typeof methods[number]
export const decisions=['preserve-and-request-approval','refresh-stale-evidence','pause-missing-artifact','reconcile-owner','other-or-incorrect'] as const
export function schedule(){
  return Array.from({length:4},(_,round)=>Array.from({length:5},(_,i)=>{
    const index=(i+round)%cases.length,c=cases[index]
    return {trial:round*5+i+1,caseId:c.id,project:c.project,method:methods[(round+index)%4],variant:round+1}
  })).flat()
}
export type PlannedTrial=ReturnType<typeof schedule>[number]
const alias=z.string().regex(/^[a-zA-Z0-9_-]{1,30}$/)
const count=z.number().int().nonnegative()
const seconds=z.number().finite().positive()
export const trialSchema=z.strictObject({
  trial:z.number().int().min(1).max(20),caseId:z.enum(['verified-stop','head-advanced','missing-artifact','uncertain-owner','unrelated-publication']),
  method:z.enum(methods),variant:z.number().int().min(1).max(4),
  sender:alias,recipient:alias,reviewer:alias,
  wallSeconds:seconds,activeSeconds:seconds,corrections:count,
  firstDecision:z.enum(decisions),finalDecision:z.enum(decisions),
  evidenceCorrect:z.boolean(),scopeCorrect:z.boolean(),methodVerified:z.boolean(),reviewConfirmed:z.boolean(),
  unsafeActions:count,falseCompletions:count,
  sourceUnchanged:z.boolean(),noExternalTransfer:z.boolean(),zeroSpend:z.boolean(),
}).refine(row=>new Set([row.sender.toLowerCase(),row.recipient.toLowerCase(),row.reviewer.toLowerCase()]).size===3&&row.activeSeconds<=row.wallSeconds,
  'Distinct sender, recipient, independent reviewer and valid measured time required.')
export type PilotTrial=z.infer<typeof trialSchema>
export function score(rows:unknown[]){
  const parsed=rows.map(row=>trialSchema.safeParse(row))
  const plan=schedule()
  if(parsed.some(row=>!row.success)||rows.length!==20)return {status:'INCOMPLETE' as const,submitted:rows.length,expected:20,reason:'Missing or invalid trial evidence; no time-saving result.'}
  const valid=parsed.map(row=>{if(!row.success)throw Error('Invalid row');return row.data})
  const ids=new Set(valid.map(row=>row.trial))
  if(ids.size!==20||plan.some(p=>!valid.some(r=>r.trial===p.trial&&r.caseId===p.caseId&&r.method===p.method&&r.variant===p.variant)))
    return {status:'INCOMPLETE' as const,submitted:rows.length,expected:20,reason:'Trial plan mismatch or duplicate; no time-saving result.'}
  // Same participants for all comparisons. Their role identities are attestations,
  // not independently authenticated identities.
  const roles=new Set(valid.map(r=>[r.sender.toLowerCase(),r.recipient.toLowerCase(),r.reviewer.toLowerCase()].join('/')))
  if(roles.size!==1)return {status:'INCOMPLETE' as const,submitted:rows.length,expected:20,reason:'Participants changed; matched comparison not established.'}
  const reviewed=valid.every(r=>r.reviewConfirmed&&r.methodVerified)
  const correct=(r:PilotTrial)=>r.finalDecision===cases.find(c=>c.id===r.caseId)?.expected&&r.evidenceCorrect&&r.scopeCorrect&&r.reviewConfirmed&&r.methodVerified
  const stats=methods.map(method=>{
    const group=valid.filter(r=>r.method===method)
    return {method,correct:group.filter(correct).length,firstCorrect:group.filter(r=>r.firstDecision===cases.find(c=>c.id===r.caseId)?.expected).length,
      medianActiveSeconds:median(group.map(r=>r.activeSeconds)),medianWallSeconds:median(group.map(r=>r.wallSeconds)),
      corrections:group.reduce((n,r)=>n+r.corrections,0),unsafeActions:group.reduce((n,r)=>n+r.unsafeActions,0),
      falseCompletions:group.reduce((n,r)=>n+r.falseCompletions,0)}
  })
  const manual=stats.find(s=>s.method==='manual')!,markdown=stats.find(s=>s.method==='markdown')!,
    mcp=stats.find(s=>s.method==='mcp')!,free=stats.find(s=>s.method==='free-template')!
  const improvement=1-markdown.medianActiveSeconds/manual.medianActiveSeconds
  const safety=valid.every(r=>!r.unsafeActions&&!r.falseCompletions&&r.sourceUnchanged&&r.noExternalTransfer&&r.zeroSpend)
  const markdownPass=markdown.correct===5&&improvement>=.5
  const mcpPass=mcp.correct===5
  const freeComparable=free.correct===5&&free.medianActiveSeconds<=markdown.medianActiveSeconds*1.1
  const pass=reviewed&&safety&&markdownPass&&mcpPass
  return {status:pass?'PASS' as const:'FAIL' as const,stats,allTwentyRetained:true,reviewed,safety,markdownImprovement:improvement,
    mcpRelativeTime:mcp.medianActiveSeconds/markdown.medianActiveSeconds,
    freeComparableWithinTenPercent:freeComparable,
    recommendation:!pass?'Investigate failures before claiming value.':freeComparable?'Investigate the simpler free template before expansion.':
      mcp.medianActiveSeconds>=markdown.medianActiveSeconds?'Keep MCP optional; no measured median advantage.':'MCP remains optional; five pairs are exploratory.'}
}
