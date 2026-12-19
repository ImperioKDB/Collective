import type { ProjectId, ProjectView, Source } from '../portfolio/contracts.ts'
import type { Capture } from '../repository/intelligence.ts'

// Only these literal, pre-reviewed fixture strings may leave the workspace.
// Never export user-entered notes, titles, instructions, URLs, identities,
// absolute paths, raw files, arbitrary identifiers or evidence payloads.
const allowedText = new Set([
  'Recover the interrupted dashboard review',
  'Review the waitlist release checklist',
  'Disposable fixtures only. No publication, private repository access or external execution.',
  'Reconcile interrupted review', 'Review the next handoff',
  'Review the captured baseline', 'Authorize local checklist review',
  'Record a supported review outcome', 'Confirm the permitted scope',
  'Synthetic fixture was observed clean', 'Review stays within disposable fixtures',
  'Record the review outcome',
])
const withheld = '[Local text withheld; ask the owner for approved context]'
const safeText = (value: string, seed: boolean) => seed && allowedText.has(value) ? value : withheld
const states = ['blocked', 'awaiting_approval', 'in_review', 'running', 'ready', 'pending', 'done']
const verdicts = ['pass', 'fail', 'unverified']
const timestamp = (value: string | undefined) =>
  value && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) ? value : null
function safeSource(value: Source | undefined) {
  return value && value.branch === 'main' && /^[0-9a-f]{40}$/.test(value.head) &&
    /^[0-9a-f]{64}$/.test(value.fingerprint) && ['clean', 'dirty', 'unknown'].includes(value.state)
    ? { branch: 'main', head: value.head, fingerprint: value.fingerprint, state: value.state } : null
}
export type Freshness = 'match' | 'changed' | 'unknown' | 'unavailable'
export function projectHandoff(project: ProjectView, observation: Capture, checkedAt: string) {
  const recorded = safeSource(project.source)
  const observed = observation.kind === 'observed' && observation.project === project.id ? safeSource(observation.source) : null
  let freshness: Freshness = 'unknown'
  let reason = 'Source observation incomplete; refresh the saved record.'
  if (project.access !== 'available' || observation.kind === 'denied') {
    freshness = 'unavailable'
    reason = 'Fixture access unavailable.'
  } else if (observation.kind === 'unknown' && observation.reason === 'artifact-missing') {
    reason = 'Required synthetic artifact.txt is missing; keep affected criteria open.'
  } else if (recorded && observed && recorded.state !== 'unknown') {
    if (recorded.state !== 'clean' || observed.state !== 'clean' ||
        recorded.head !== observed.head || recorded.fingerprint !== observed.fingerprint) {
      freshness = 'changed'
      reason = 'Source differs from a clean saved checkpoint; reconcile before relying on evidence.'
    } else {
      freshness = 'match'
      reason = 'Clean saved source matched at the recorded check time.'
    }
  }
  const objectives = project.objectives.map((objective, oi) => ({
    ref: 'objective-' + (oi + 1),
    outcome: safeText(objective.outcome, objective.id === 'continuity'),
    exclusions: safeText(objective.exclusions, objective.id === 'continuity'),
    qualityStandard: objective.standard === 'standard-1' ? 'standard-1' : 'Unrecognized standard; review required',
    designReference: 'Not supplied; do not infer design acceptance',
    tasks: objective.tasks.map((task, ti) => ({
      ref: 'task-' + (ti + 1),
      title: safeText(task.title, objective.id === 'continuity'),
      dependencies: task.needs.map(id => {
        const index = objective.tasks.findIndex(t => t.id === id)
        return index < 0 ? 'unknown prerequisite' : 'task-' + (index + 1)
      }),
      requiresApproval: task.approval === true,
      recordedApproval: task.approved === true,
      ownership: task.uncertain ? 'uncertain' : task.owner && !task.resultId ? 'active' : 'clear',
      recordedState: states.includes(task.state) ? task.state : 'blocked',
      currentState: freshness === 'match' && states.includes(task.state) ? task.state : 'blocked',
      criteria: task.criteria.map((criterion, ci) => ({
        ref: 'criterion-' + (ci + 1),
        description: safeText(criterion.description, objective.id === 'continuity'),
        recordedVerdict: verdicts.includes(criterion.verdict) ? criterion.verdict : 'unverified',
        currentVerdict: freshness === 'match' && verdicts.includes(criterion.verdict) ? criterion.verdict : 'unverified',
        reportedClaims: criterion.evidence.filter(e => e.kind === 'claim').length,
        independentPassingRecords: criterion.evidence.filter(e => e.kind !== 'claim' && e.by !== e.producer && e.result === 'pass').length,
        failureRecords: criterion.evidence.filter(e => e.result === 'fail').length,
        unknownRecords: criterion.evidence.filter(e => e.result === 'unknown').length,
      })),
    })),
  }))
  const targetIndex = project.objectives.findIndex(o => o.id === project.next.objective)
  const taskIndex = targetIndex < 0 ? -1 : project.objectives[targetIndex].tasks.findIndex(t => t.id === project.next.task)
  const target = targetIndex < 0 || taskIndex < 0 ? null : objectives[targetIndex].tasks[taskIndex]
  let nextAction: string
  if (freshness === 'unavailable') nextAction = 'Stop; fixture access is unavailable.'
  else if (objectives.some(o => o.tasks.some(t => t.ownership === 'uncertain' || t.ownership === 'active')))
    nextAction = 'Reconcile or confirm recorded ownership with the owner before taking work.'
  else if (freshness !== 'match') nextAction = observation.kind === 'unknown' && observation.reason === 'artifact-missing'
    ? 'Pause for the missing synthetic artifact; request it from the owner and obtain fresh evidence.'
    : 'Refresh and reconcile source; obtain fresh evidence before acceptance.'
  else if (target && (target.title === withheld || objectives[targetIndex].outcome === withheld ||
    objectives[targetIndex].exclusions === withheld || target.criteria.some(c => c.description === withheld)))
    nextAction = 'Ask the owner for approved context before acting on withheld task details.'
  else nextAction = ({
    blocked: 'Resolve the recorded blocker with the owner.',
    awaiting_approval: 'Request owner approval; do not execute the task.',
    in_review: 'Inspect independent criterion evidence and obtain an owner decision.',
    running: 'Confirm existing ownership before taking work.',
    ready: 'Review the permitted task with the owner; no execution permission is transferred.',
    pending: 'Complete prerequisites before proceeding.',
    done: 'Review recorded outcomes; no unfinished task selected.',
  } as Record<string,string>)[project.next.state] ?? 'Ask the owner to review the current checkpoint.'
  return {
    schemaVersion: 1 as const,
    scope: 'disposable-fixtures' as const,
    project: (project.id === 'dashboard' ? 'dashboard' : 'waitlist') as ProjectId,
    checkpointId: project.id + '-v' + project.version,
    checkpointVersion: project.version,
    recordedAt: timestamp(project.at),
    sourceRecordedAt: timestamp(project.capturedAt),
    checkedAt: timestamp(checkedAt),
    freshness,
    reason,
    recordedSource: recorded,
    observedSource: observed,
    // Scope list, not an assertion that every file currently exists.
    permittedFixturePaths: ['artifact.txt', 'package-lock.json', 'quality.txt', 'status.txt', 'notes.txt'],
    qualityRequirements: [
      'Preserve the recorded objective, exclusions and acceptance criteria.',
      'Require independent current evidence and owner acceptance; a reported claim is not proof.',
      'Recheck source, ownership, prerequisites and approval before resuming.',
      'Preserve protected journeys, applicable accessibility and design requirements; no design approval is implied.',
      'No private repositories, external execution, publication, deployments, paid services or provider login.',
    ],
    objectives,
    nextTask: target ? { objective: objectives[targetIndex].ref, task: target.ref } : null,
    nextAction,
    limitations: [
      'Only pre-reviewed fixture text and bounded structural facts are included; other local text and raw evidence are withheld.',
      'Recorded evidence counts are historical observations, not fresh checks or real-provider verification.',
      'This snapshot is not an execution authorization; revalidate before relying on it.',
      'Exported files cannot be recalled. Another client may forward its input to a provider; no such transfer is authorized.',
    ],
  }
}
export type HandoffProjection = ReturnType<typeof projectHandoff>
export function stableProjection(value: HandoffProjection) {
  const { checkedAt: _checkedAt, ...facts } = value
  return JSON.stringify(facts)
}
export function renderMarkdown(p: HandoffProjection) {
  const lines = [
    '# Collective fixture handoff', '',
    'Project: ' + p.project + ' / ' + p.checkpointId,
    'Source freshness: ' + p.freshness + ' — ' + p.reason,
    'Checked at: ' + (p.checkedAt ?? 'Unknown'),
    'Next safe action: ' + p.nextAction, '',
    'This is a read-only, disposable-fixture snapshot. Revalidate before use. Exported files cannot be recalled.', '',
    '## Objectives and unresolved criteria', '',
  ]
  for (const o of p.objectives) {
    lines.push('### ' + o.ref + ': ' + o.outcome, '', 'Exclusions: ' + o.exclusions, '')
    for (const t of o.tasks) {
      lines.push('- ' + t.ref + ': ' + t.title + ' (' + t.currentState + ')')
      for (const c of t.criteria) lines.push('  - ' + c.description + ': ' + c.currentVerdict)
    }
    lines.push('')
  }
  lines.push('## Versioned handoff data', '', '```json', JSON.stringify(p, null, 2), '```', '')
  return lines.join('\n')
}
