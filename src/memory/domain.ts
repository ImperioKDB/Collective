import { z } from 'zod'

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/)
const note = z.string().trim().min(1).max(1500)
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const taskSpec = z.strictObject({
  id,
  title: note,
  needs: z.array(id).max(100).default([]),
  criteria: z
    .array(z.strictObject({ id, description: note }))
    .min(1)
    .max(50),
  approval: z.boolean().default(false),
})
const target = { objective: id, task: id }
const source = z.strictObject({
  branch: note,
  head: z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/),
  fingerprint: digest,
  state: z.enum(['clean', 'dirty', 'unknown']),
})
const proof = z.strictObject({
  id,
  criterion: id,
  producer: id,
  source: digest,
  artifact: digest,
  kind: z.enum(['claim', 'review', 'check']),
  result: z.enum(['pass', 'fail', 'unknown']),
  reference: note,
  environment: note,
})
export const command = z.strictObject({
  project: id,
  actor: id,
  operation: id,
  expected: z.number().int().nonnegative(),
  action: z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('create'),
      name: note,
      worktree: id,
      priority: z.number().int().min(1).max(5),
    }),
    z.strictObject({
      type: z.literal('plan'),
      id,
      outcome: note,
      exclusions: note,
      standard: note,
      tasks: z.array(taskSpec).min(1).max(100),
    }),
    z.strictObject({ type: z.literal('capture'), source, next: note }),
    z.strictObject({ type: z.literal('prioritize'), priority: z.number().int().min(1).max(5) }),
    z.strictObject({ type: z.literal('approve'), ...target, reason: note }),
    z.strictObject({ type: z.literal('claim'), ...target }),
    z.strictObject({ type: z.literal('interrupt'), ...target, reason: note }),
    z.strictObject({ type: z.literal('release'), ...target, reason: note }),
    z.strictObject({
      type: z.literal('submit'),
      ...target,
      resultId: id,
      artifact: digest,
      summary: note,
    }),
    z.strictObject({ type: z.literal('evidence'), ...target, proof }),
    z.strictObject({
      type: z.literal('decide'),
      ...target,
      decision: z.enum(['accept', 'reject', 'reopen']),
      reason: note,
    }),
  ]),
})
export type Input = z.input<typeof command>
type Action = z.output<typeof command>['action']
type Task = z.output<typeof taskSpec> & {
  owner?: string
  approved?: boolean
  uncertain?: string
  resultId?: string
  artifact?: string
  evidence: (z.output<typeof proof> & { by: string })[]
  decision?: 'accept' | 'reject' | 'reopen'
}
type Objective = Omit<Extract<Action, { type: 'plan' }>, 'type' | 'tasks'> & { tasks: Task[] }
export type Project = {
  name: string
  worktree: string
  priority: number
  owner: string
  objectives: Objective[]
  source?: z.output<typeof source>
  next?: string
}

function ensure(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(reason)
}

function planTasks(spec: z.output<typeof taskSpec>[]): Task[] {
  const graph = new Map(spec.map((t) => [t.id, t.needs]))
  ensure(graph.size === spec.length, 'duplicate task')
  const done = new Set<string>(),
    visiting = new Set<string>()
  function visit(key: string) {
    if (done.has(key)) return
    ensure(!visiting.has(key), 'dependency cycle')
    const edges = graph.get(key)
    ensure(edges, 'missing prerequisite')
    visiting.add(key)
    edges.forEach(visit)
    visiting.delete(key)
    done.add(key)
  }
  return spec.map((t) => {
    ensure(new Set(t.criteria.map((c) => c.id)).size === t.criteria.length, 'duplicate criterion')
    visit(t.id)
    return { ...t, evidence: [] }
  })
}

// The store records local attributions. Caller identity must be bound by a trusted
// adapter before accepting input from another process or a human-facing API.
export function verdict(task: Task, criterion: string) {
  const items = task.evidence.filter((e) => e.criterion === criterion)
  if (items.some((e) => e.result === 'fail')) return 'fail'
  if (items.some((e) => e.result === 'unknown')) return 'unverified'
  return items.some((e) => e.kind !== 'claim' && e.by !== task.owner && e.result === 'pass')
    ? 'pass'
    : 'unverified'
}
function verified(t: Task) {
  return !!t.resultId && t.criteria.every((c) => verdict(t, c.id) === 'pass')
}
function cleared(t: Task): Task {
  const { id, title, criteria, needs, approval } = t
  return { id, title, criteria, needs, approval, evidence: [] }
}
function invalidate(obj: Objective, id: string) {
  const stale = new Set([id])
  for (let i = 0; i < obj.tasks.length; i++) {
    for (const t of obj.tasks) if (t.needs.some((n) => stale.has(n))) stale.add(t.id)
  }
  for (const t of obj.tasks)
    if (stale.has(t.id)) ensure(!t.uncertain && (!t.owner || t.resultId), 'reconcile owner first')
  obj.tasks = obj.tasks.map((t) => (stale.has(t.id) ? cleared(t) : t))
}

export function status(p: Project, obj: Objective, t: Task) {
  if (t.uncertain) return ['blocked', 'Reconcile interrupted work with the owner']
  if (t.decision === 'accept') return ['done', 'Inspect accepted evidence']
  if (t.owner && !t.resultId) return ['running', 'Confirm progress with ' + t.owner]
  if (t.resultId)
    return [
      'in_review',
      verified(t) ? 'Record an owner decision' : 'Resolve missing or conflicting evidence',
    ]
  if (t.needs.some((n) => !obj.tasks.some((a) => a.id === n && a.decision === 'accept')))
    return ['pending', 'Complete prerequisites']
  if (p.source?.state !== 'clean') return ['blocked', 'Refresh and reconcile the source snapshot']
  if (t.approval && !t.approved) return ['awaiting_approval', 'Request owner approval for this task']
  return ['ready', 'Claim this task']
}

export function apply(previous: Project | undefined, actor: string, action: Action): Project {
  if (action.type === 'create') {
    ensure(!previous, 'project exists')
    return {
      name: action.name,
      worktree: action.worktree,
      priority: action.priority,
      owner: actor,
      objectives: [],
    }
  }
  ensure(previous, 'unknown project')
  const p = structuredClone(previous)
  const owner = () => ensure(actor === p.owner, 'project owner required')
  if (action.type === 'prioritize') {
    owner()
    p.priority = action.priority
    return p
  }
  if (action.type === 'plan') {
    owner()
    ensure(!p.objectives.some((o) => o.id === action.id), 'duplicate objective')
    const { id, outcome, exclusions, standard, tasks } = action
    p.objectives.push({ id, outcome, exclusions, standard, tasks: planTasks(tasks) })
    return p
  }
  if (action.type === 'capture') {
    owner()
    if (JSON.stringify(p.source) !== JSON.stringify(action.source)) {
      for (const o of p.objectives)
        o.tasks = o.tasks.map((t) =>
          t.owner && !t.resultId ? { ...t, uncertain: 'Source changed during work' } : cleared(t),
        )
    }
    p.source = action.source
    p.next = action.next
    return p
  }
  const obj = p.objectives.find((o) => o.id === action.objective)
  ensure(obj, 'unknown objective')
  const t = obj.tasks.find((a) => a.id === action.task)
  ensure(t, 'unknown task')
  const [state, reason] = status(p, obj, t)
  switch (action.type) {
    case 'approve':
      owner()
      ensure(state === 'awaiting_approval', reason!)
      t.approved = true
      break
    case 'claim':
      ensure(state === 'ready', reason!)
      t.owner = actor
      break
    case 'interrupt':
      ensure(state === 'running' && (actor === t.owner || actor === p.owner), 'active owner required')
      t.uncertain = action.reason
      break
    case 'release':
      owner()
      ensure(t.uncertain, 'reconciliation required')
      obj.tasks = obj.tasks.map((a) => (a === t ? cleared(a) : a))
      break
    case 'submit':
      ensure(state === 'running' && actor === t.owner, 'active owner required')
      t.resultId = action.resultId
      t.artifact = action.artifact
      break
    case 'evidence': {
      ensure(state === 'in_review', 'no open result')
      const e = action.proof
      ensure(e.artifact === t.artifact, 'artifact mismatch')
      ensure(
        e.producer === t.owner && e.source === p.source?.fingerprint,
        'evidence attribution or source mismatch',
      )
      ensure(
        t.criteria.some((c) => c.id === e.criterion),
        'unknown criterion',
      )
      ensure(!t.evidence.some((a) => a.id === e.id), 'duplicate evidence')
      t.evidence.push({ ...e, by: actor })
      break
    }
    case 'decide':
      owner()
      if (action.decision === 'accept') {
        ensure(state === 'in_review' && verified(t), 'independent evidence required')
        t.decision = 'accept'
      } else {
        ensure(
          action.decision === 'reopen' ? state === 'done' : state === 'in_review',
          'invalid decision',
        )
        invalidate(obj, t.id)
        obj.tasks.find((a) => a.id === t.id)!.decision = action.decision
      }
      break
  }
  return p
}
