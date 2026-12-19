import { createHash, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MemoryStore } from '../memory/store.ts'
import { status, verdict, type Input } from '../memory/domain.ts'
import { FixtureIntelligence } from '../repository/intelligence.ts'
import { projectHandoff } from '../handoff/projection.ts'
import { observeSchema, type ObserveReply } from '../handoff/contracts.ts'
import { actionSchema, type Action, type ProjectId, type ProjectView, type Reply, type Workspace, type HistoryView, type TaskView } from './contracts.ts'

const ids = ['dashboard', 'waitlist'] as const
const standard = 'standard-1'
const owner = 'founder'
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const sameSource = (a: ProjectView['source'], b: ProjectView['source']) =>
  a?.head === b?.head && a?.branch === b?.branch && a?.fingerprint === b?.fingerprint && a?.state === b?.state
const sourceLabel = (state: string) => state === 'clean' ? 'Clean at capture' : state === 'dirty' ? 'Dirty at capture' : 'Source unknown'

type SetupStage = 'local-resources' | 'fixture-create' | 'fixture-capture' | 'memory-seed' | 'memory-reopen'
const setupCodes = new Set(['ENOENT', 'EACCES', 'EPERM', 'ETIMEDOUT', 'EIO', 'ENOSPC', 'EBUSY', 'ERR_SQLITE_ERROR', 'ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX'])
// Only fixed stage labels and allowlisted error codes are shown to the authenticated
// local UI. Never surface error messages, paths, command output or environment values.
export class WorkspaceSetupError extends Error {
  readonly detail: string
  constructor(stage: SetupStage, cause?: unknown) {
    super('Workspace setup failed')
    const code = typeof cause === 'object' && cause !== null && 'code' in cause ? cause.code : undefined
    this.detail = stage + (typeof code === 'string' && setupCodes.has(code) ? ': ' + code : '')
  }
}

export type SeedPhase = 'fixture-create' | 'fixture-capture' | 'memory-seed'
type SeedObserver = (project: ProjectId, phase: SeedPhase, elapsedMs: number) => void

export class PortfolioService {
  #root = mkdtempSync(join(tmpdir(), 'collective-portfolio-'))
  #path = join(this.#root, 'memory.sqlite')
  #store = new MemoryStore(this.#path)
  #intel: FixtureIntelligence
  #fixtures = new Map<ProjectId, ReturnType<FixtureIntelligence['create']>>()
  #revoked = new Set<ProjectId>()
  #busy = false

  constructor(intel = new FixtureIntelligence()) { this.#intel = intel }

  static async create(intel?: FixtureIntelligence, onSeedPhase?: SeedObserver) {
    let service: PortfolioService
    try { service = new PortfolioService(intel) }
    catch (e) { throw new WorkspaceSetupError('local-resources', e) }
    try { await service.#seed(onSeedPhase); return service }
    catch (e) {
      try { service.close() } catch { /* preserve the original sanitized failure */ }
      throw e instanceof WorkspaceSetupError ? e : new WorkspaceSetupError('memory-seed', e)
    }
  }
  close() {
    try { this.#store.close() } finally {
      try { this.#intel.close() } finally { rmSync(this.#root, { recursive: true, force: true }) }
    }
  }
  #commit(project: ProjectId, action: Input['action'], actor = owner) {
    return this.#store.commit({ project, actor, operation: randomUUID(), expected: this.#store.read(project)?.version ?? 0, action })
  }
  async #seed(onSeedPhase?: SeedObserver) {
    for (const [i, project] of ids.entries()) {
      let started = performance.now()
      let fixture: ReturnType<FixtureIntelligence['create']>
      try { fixture = this.#intel.create(project) }
      catch (e) { throw new WorkspaceSetupError('fixture-create', e) }
      onSeedPhase?.(project, 'fixture-create', performance.now() - started)
      this.#fixtures.set(project, fixture)
      started = performance.now()
      let observation: Awaited<ReturnType<FixtureIntelligence['capture']>>
      try { observation = await this.#intel.capture(project, fixture.grant, standard) }
      catch (e) { throw new WorkspaceSetupError('fixture-capture', e) }
      if (observation.kind !== 'observed' || observation.source.state !== 'clean') throw new WorkspaceSetupError('fixture-capture')
      onSeedPhase?.(project, 'fixture-capture', performance.now() - started)
      started = performance.now()
      this.#commit(project, { type: 'create', name: project === 'dashboard' ? 'Dashboard' : 'Waitlist', worktree: fixture.worktree, priority: i + 1 })
      this.#commit(project, {
        type: 'plan', id: 'continuity', standard,
        outcome: project === 'dashboard' ? 'Recover the interrupted dashboard review' : 'Review the waitlist release checklist',
        exclusions: 'Disposable fixtures only. No publication, private repository access or external execution.',
        tasks: project === 'dashboard' ? [
          { id: 'review', title: 'Reconcile interrupted review', criteria: [{ id: 'reviewed', description: 'Record a supported review outcome' }] },
          { id: 'handoff', title: 'Review the next handoff', needs: ['review'], criteria: [{ id: 'scope', description: 'Confirm the permitted scope' }] },
        ] : [
          { id: 'baseline', title: 'Review the captured baseline', criteria: [{ id: 'clean', description: 'Synthetic fixture was observed clean' }] },
          { id: 'approval', title: 'Authorize local checklist review', approval: true, criteria: [{ id: 'scope', description: 'Review stays within disposable fixtures' }] },
          { id: 'handoff', title: 'Review the next handoff', needs: ['baseline', 'approval'], criteria: [{ id: 'record', description: 'Record the review outcome' }] },
        ],
      })
      this.#commit(project, { type: 'capture', source: observation.source, next: 'Review recorded evidence' })
      if (project === 'dashboard') {
        this.#commit(project, { type: 'claim', objective: 'continuity', task: 'review' }, 'fixture-worker')
      } else {
        const target = { objective: 'continuity', task: 'baseline' }
        const summary = 'Synthetic artifact: captured source was clean.'
        const artifact = digest(summary + observation.source.fingerprint)
        this.#commit(project, { type: 'claim', ...target }, 'fixture-worker')
        this.#commit(project, { type: 'submit', ...target, resultId: randomUUID(), artifact, summary }, 'fixture-worker')
        // A deterministic check of the actual disposable capture, not a review of a real project.
        this.#commit(project, { type: 'evidence', ...target, proof: {
          id: randomUUID(), criterion: 'clean', producer: 'fixture-worker', source: observation.source.fingerprint,
          artifact, kind: 'check', result: 'pass', reference: 'FixtureIntelligence capture returned observed / clean',
          environment: 'Disposable fixture; source-state check only',
        } }, 'fixture-check')
      }
      onSeedPhase?.(project, 'memory-seed', performance.now() - started)
    }
    // Reopen the real SQLite store to exercise recovery, while keeping the fixture authority alive.
    try {
      this.#store.close()
      this.#store = new MemoryStore(this.#path)
    } catch (e) { throw new WorkspaceSetupError('memory-reopen', e) }
  }

  view(): Workspace {
    const projects = ids.map((id): ProjectView => {
      const row = this.#store.read(id)!
      const data = row.data
      const revoked = this.#revoked.has(id)
      const history = this.#store.history(id)
      const captures = history.filter(r => r.event.action.type === 'capture')
      const last = captures.at(-1)
      const objectives = data.objectives.map(o => ({
        id: o.id, outcome: o.outcome, exclusions: o.exclusions, standard: o.standard,
        tasks: o.tasks.map((t): TaskView => {
          const [state, reason] = status(data, o, t)
          const submission = history.find(r => r.event.action.type === 'submit' && r.event.action.resultId === t.resultId)?.event.action
          return {
            id: t.id, title: t.title, needs: t.needs, approval: t.approval, approved: !!t.approved,
            state: revoked ? 'blocked' : state,
            reason: revoked ? 'Fixture access revoked; no further task actions permitted.' : reason,
            owner: t.owner, uncertain: t.uncertain, resultId: t.resultId, decision: t.decision,
            summary: submission?.type === 'submit' ? submission.summary : undefined,
            criteria: t.criteria.map(c => ({ id: c.id, description: c.description, verdict: verdict(t, c.id),
              evidence: t.evidence.filter(e => e.criterion === c.id) })),
          }
        }),
      }))
      const all = objectives.flatMap(o => o.tasks.map(t => ({ ...t, objective: o.id })))
      const next = ['blocked', 'awaiting_approval', 'in_review', 'running', 'ready', 'pending'].map(s => all.find(t => t.state === s)).find(t => t !== undefined)
      const events: HistoryView[] = history.map(h => {
        const a = h.event.action
        const task = 'task' in a ? a.task : undefined
        const reason = 'reason' in a ? a.reason : undefined
        let label: string = a.type
        if (a.type === 'capture') label = sourceLabel(a.source.state)
        else if (a.type === 'decide') label = 'Owner decision: ' + a.decision
        else if (a.type === 'evidence') label = a.proof.kind === 'claim' ? 'Reported claim recorded' : 'Synthetic check recorded'
        else if (a.type === 'submit') label = 'Synthetic result attached'
        else if (a.type === 'release') label = 'Interruption reconciled'
        else if (a.type === 'plan') label = 'Objective saved'
        else if (a.type === 'prioritize') label = 'Priority changed'
        const acceptedTask = a.type === 'decide' && a.decision === 'accept'
          ? h.data.objectives.find(o => o.id === a.objective)?.tasks.find(t => t.id === a.task) : undefined
        return { version: h.version, at: h.at, label, task, reason, source: h.data.source,
          accepted: acceptedTask ? acceptedTask.criteria.map(c => ({ criterion: c.description,
            verdict: verdict(acceptedTask, c.id), evidence: acceptedTask.evidence.filter(e => e.criterion === c.id) })) : undefined }
      }).reverse()
      return { id, name: data.name, priority: data.priority, version: row.version, at: row.at,
        access: revoked ? 'revoked' : 'available', source: data.source, capturedAt: last?.at,
        objectives, history: events,
        next: revoked ? { state: 'blocked', label: 'Access revoked. Recorded history only.' } :
          next ? { state: next.state, label: next.reason, objective: next.objective, task: next.id } :
          { state: 'done', label: 'No unfinished tasks. Review recorded outcomes.' } }
    }).sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
    return { projects, scope: 'disposable-fixtures' }
  }

  // Read-only owner-side handoff observation. The worker retains all authority;
  // the bridge and client never receive fixture roots, grants or memory rows.
  async observe(raw: unknown): Promise<ObserveReply> {
    const parsed = observeSchema.safeParse(raw)
    if (!parsed.success) return { ok:false, status:400, message:'Invalid checkpoint request.' }
    if (this.#busy) return { ok:false, status:409, reason:'unavailable', message:'Another local action is in progress.' }
    this.#busy = true
    try {
      const { project, expected } = parsed.data
      const row = this.#store.read(project)
      const fixture = this.#fixtures.get(project)
      if (!row || !fixture || this.#revoked.has(project))
        return { ok:false, status:409, reason:'unavailable', message:'Fixture access unavailable.' }
      if (row.version !== expected)
        return { ok:false, status:409, reason:'changed', message:'Checkpoint changed. Prepare a new preview.' }
      const observation = await this.#intel.capture(project, fixture.grant, standard)
      if (observation.kind === 'denied' || this.#revoked.has(project))
        return { ok:false, status:409, reason:'unavailable', message:'Fixture access unavailable.' }
      if (this.#store.read(project)?.version !== expected)
        return { ok:false, status:409, reason:'changed', message:'Checkpoint changed. Prepare a new preview.' }
      const view = this.view().projects.find(p => p.id === project)
      if (!view) return { ok:false, status:409, reason:'unavailable', message:'Checkpoint unavailable.' }
      return { ok:true, projection:projectHandoff(view, observation, new Date().toISOString()) }
    } catch {
      return { ok:false, status:500, reason:'unavailable', message:'Handoff observation unavailable.' }
    } finally { this.#busy = false }
  }

  async execute(raw: unknown): Promise<Reply> {
    const parsed = actionSchema.safeParse(raw)
    if (!parsed.success) return { ok: false, status: 400, message: 'Invalid or incomplete action. Your draft has not been saved.' }
    if (this.#busy) return { ok: false, status: 409, message: 'Another local action is in progress.' }
    this.#busy = true
    try { return await this.#execute(parsed.data) }
    catch { return { ok: false, status: 409, message: 'Action blocked by the current task or evidence state. Review the latest record.', view: this.view() } }
    finally { this.#busy = false }
  }
  async #execute(a: Action): Promise<Reply> {
    const p = this.#store.read(a.project)!
    const fixture = this.#fixtures.get(a.project)!
    const conflict = (message: string): Reply => ({ ok: false, status: 409, message, view: this.view() })
    const success = (notice: string): Reply => ({ ok: true, notice, view: this.view() })
    if (p.version !== a.expected) return conflict('The checkpoint has changed. Review the latest record and retry.')
    if (this.#revoked.has(a.project)) return conflict('Repository access was revoked. History is available, but actions are blocked.')
    if (p.version >= 150) return conflict('Fixture history limit reached. Start a new disposable session.')
    const source = p.data.source!
    if (a.kind === 'revoke') {
      this.#commit(a.project, { type: 'capture', source: { ...source, state: 'unknown' }, next: 'Fixture access revoked' })
      if (!this.#intel.revoke(a.project, fixture.grant)) throw Error('Revocation failed')
      this.#revoked.add(a.project)
      return success('Fixture access revoked. Previous decisions are historical.')
    }
    if (a.kind === 'priority') {
      this.#commit(a.project, { type: 'prioritize', priority: a.priority })
      return success('Project priority saved.')
    }
    if (a.kind === 'plan') {
      if (p.data.objectives.length >= 8) return conflict('This fixture supports up to eight objectives.')
      for (const [i, task] of a.tasks.entries()) {
        if (new Set(task.needs).size !== task.needs.length || task.needs.some(n => n >= i))
          return { ok: false, status: 400, message: 'Dependencies must refer to distinct earlier tasks.' }
      }
      this.#commit(a.project, { type: 'plan', id: 'obj-' + randomUUID(), outcome: a.outcome, exclusions: a.exclusions,
        standard, tasks: a.tasks.map((task, i) => ({
          id: 'task-' + (i + 1), title: task.title, approval: task.approval,
          needs: task.needs.map(n => 'task-' + (n + 1)),
          criteria: task.criteria.map((description, k) => ({ id: 'criterion-' + (k + 1), description })),
        })) })
      return success('Objective saved as a new local record.')
    }
    const needsFresh = a.kind === 'refresh' || a.kind === 'claim' || a.kind === 'approve' ||
      a.kind === 'submit' || a.kind === 'report' || (a.kind === 'decide' && a.decision === 'accept')
    if (needsFresh) {
      const result = await this.#intel.refreshForMemory(a.project, fixture.grant, {
        project: a.project, worktree: fixture.worktree, standard, observedAt: p.at, source,
      }, standard)
      if (result.kind === 'denied') return conflict('Fixture access denied. No action applied.')
      const changed = !sameSource(source, result.action.source)
      if (a.kind === 'refresh' || changed) this.#commit(a.project, result.action)
      if (a.kind === 'refresh') return success(result.action.source.state === 'clean'
        ? 'Fresh fixture observation recorded.' : 'Observation incomplete or dirty. Review is blocked.')
      if (changed || result.action.source.state !== 'clean')
        return conflict('Source evidence changed or is unavailable. Review the refreshed checkpoint before continuing.')
    }
    // No caller-controlled identities, digests, checks, paths or executable inputs.
    if (!('objective' in a)) return conflict('Action unavailable.')
    const objective = p.data.objectives.find(o => o.id === a.objective)
    const task = objective?.tasks.find(t => t.id === a.task)
    if (!objective || !task) return conflict('Task is unavailable in this project.')
    const target = { objective: objective.id, task: task.id }
    switch (a.kind) {
      case 'reconcile': this.#commit(a.project, { type: 'release', ...target, reason: a.reason }); break
      case 'approve': this.#commit(a.project, { type: 'approve', ...target, reason: a.reason }); break
      case 'claim': this.#commit(a.project, { type: 'claim', ...target }); break
      case 'interrupt': this.#commit(a.project, { type: 'interrupt', ...target, reason: a.reason }); break
      case 'submit': this.#commit(a.project, { type: 'submit', ...target, resultId: randomUUID(),
        artifact: digest(a.summary), summary: a.summary }); break
      case 'report': {
        if (!task.owner || !task.artifact) return conflict('Attach a local result first.')
        this.#commit(a.project, { type: 'evidence', ...target, proof: { id: randomUUID(), criterion: a.criterion,
          producer: task.owner, artifact: task.artifact, source: source.fingerprint, kind: 'claim',
          result: a.result, reference: a.reference, environment: 'Founder-reported fixture claim; not independent verification' } })
        break
      }
      case 'decide': this.#commit(a.project, { type: 'decide', ...target, decision: a.decision, reason: a.reason }); break
    }
    return success('Local record updated. No external task executed.')
  }
}
