import { randomBytes, timingSafeEqual } from 'node:crypto'
import { observeSchema, shareSchema, readSchema, type BrowserReply, type ReadReply, type ObserveReply, type Preview, type Failure } from './contracts.ts'
import { renderMarkdown, stableProjection } from './projection.ts'
import type { ProjectId } from '../portfolio/contracts.ts'

type Observe = (input: { project: ProjectId; expected: number }) => Promise<ObserveReply>
type Active = { token: string; preview: Preview; expiresAt: number }
const random = () => randomBytes(32).toString('hex')
const denied = (): Failure => ({ ok:false, status:403, message:'Handoff grant unavailable.' })
const invalid = (): Failure => ({ ok:false, status:400, message:'Invalid handoff request.' })
const changed = (): Failure => ({ ok:false, status:409, reason:'changed', message:'Checkpoint or source changed. Prepare a new preview.' })
const unavailable = (): Failure => ({ ok:false, status:409, reason:'unavailable', message:'Handoff unavailable. Prepare a new preview.' })
function sameToken(a: unknown, b: string) {
  return typeof a === 'string' && /^[0-9a-f]{64}$/.test(a) &&
    timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
}

// One in-memory preview and one read-only grant for the current owner session.
// No path, command, credential store, provider or database access in this broker.
export class HandoffBroker {
  #preview?: Preview
  #active?: Active
  #closed = false
  #epoch = 0
  readonly #observe: Observe
  readonly #clock: () => number
  readonly #log: (event: string) => void
  constructor(observe: Observe, clock = Date.now, log = (event: string) => console.error(event)) {
    this.#observe = observe
    this.#clock = clock
    this.#log = log
  }
  revoke(): BrowserReply {
    this.#active = undefined
    this.#epoch++
    this.#log('handoff revoke: complete')
    return { ok:true, revoked:true }
  }
  revokeProject(project: unknown) {
    if (this.#preview?.projection.project === project) {
      this.#preview = undefined
      this.revoke()
    }
  }
  close() {
    this.#closed = true
    this.#preview = undefined
    this.revoke()
  }
  // Validate before reading an unauthenticated request body; validate again
  // after the asynchronous observation and immediately before sending data.
  permits(token: unknown) {
    return !this.#closed && !!this.#active && this.#clock() < this.#active.expiresAt && sameToken(token, this.#active.token)
  }
  async preview(input: unknown, sessionExpiry: number): Promise<BrowserReply> {
    const parsed = observeSchema.safeParse(input)
    if (!parsed.success) return invalid()
    if (this.#closed || sessionExpiry <= this.#clock()) return unavailable()
    this.#preview = undefined
    this.revoke()
    const result = await this.#observe(parsed.data)
    if (this.#closed || sessionExpiry <= this.#clock()) return unavailable()
    if (!result.ok) return result
    const projection = result.projection
    if (projection.project !== parsed.data.project || projection.checkpointVersion !== parsed.data.expected ||
        projection.freshness === 'unavailable') return unavailable()
    const preview: Preview = {
      previewId:random(), projection, markdown:renderMarkdown(projection),
      expiresAt: Math.min(sessionExpiry, this.#clock() + 5*60_000),
    }
    this.#preview = preview
    this.#log('handoff preview: complete')
    return { ok:true, preview }
  }
  async #check(p: Preview): Promise<ObserveReply> {
    const result = await this.#observe({ project:p.projection.project, expected:p.projection.checkpointVersion })
    if (this.#closed || this.#preview !== p || this.#clock() >= p.expiresAt) return unavailable()
    return result
  }
  async share(kind: 'export' | 'grant', input: unknown, origin: string, sessionExpiry: number): Promise<BrowserReply> {
    const parsed = shareSchema.safeParse(input)
    if (!parsed.success) return invalid()
    const p = this.#preview
    if (this.#closed || !p || !sameToken(parsed.data.previewId, p.previewId) ||
        this.#clock() >= p.expiresAt || this.#clock() >= sessionExpiry) return unavailable()
    const epoch = this.#epoch
    const result = await this.#check(p)
    if (!result.ok) return result
    if (this.#closed || this.#clock() >= sessionExpiry || result.projection.freshness === 'unavailable') return unavailable()
    if (stableProjection(p.projection) !== stableProjection(result.projection)) return changed()
    if (kind === 'export') {
      this.#log('handoff export: complete')
      return { ok:true, markdown:p.markdown, filename:'collective-' + p.projection.checkpointId + '.md' }
    }
    if (epoch !== this.#epoch) return unavailable()
    const active: Active = {
      token:random(), preview:p, expiresAt:Math.min(sessionExpiry, p.expiresAt, this.#clock()+2*60_000),
    }
    this.#active = active
    this.#log('handoff grant: issued')
    return { ok:true, grant:{ token:active.token, origin, expiresAt:active.expiresAt, checkpointId:p.projection.checkpointId } }
  }
  async read(token: unknown, input: unknown): Promise<ReadReply> {
    if (!this.permits(token)) return denied()
    const active = this.#active!
    const parsed = readSchema.safeParse(input)
    if (!parsed.success) return invalid()
    const { method, arguments: args } = parsed.data
    const p = active.preview
    if (args.checkpointId !== undefined && args.checkpointId !== p.projection.checkpointId) {
      this.#log('handoff read: scope denied')
      return denied()
    }
    const result = await this.#check(p)
    if (this.#active !== active || !this.permits(token)) return denied()
    const checkedAt = new Date(this.#clock()).toISOString()
    const compare = (state: 'match' | 'changed' | 'unknown' | 'unavailable', reason: string): ReadReply => {
      this.#log('handoff compare_revision: ' + state)
      return { ok:true, comparison:{ checkpointId:p.projection.checkpointId, result:state, reason, checkedAt } }
    }
    if (!result.ok) {
      if (method === 'compare_revision')
        return result.reason === 'changed' ? compare('changed','Saved checkpoint version changed.') :
          compare('unavailable','Current fixture observation unavailable.')
      return result.reason === 'changed' ? changed() : unavailable()
    }
    if (method === 'compare_revision') return compare(result.projection.freshness, result.projection.reason)
    if (result.projection.freshness === 'unavailable') return unavailable()
    if (stableProjection(result.projection) !== stableProjection(p.projection)) return changed()
    this.#log('handoff get_checkpoint: complete')
    // Return the exact approved preview, with its original observation time.
    // A newly observed value never silently replaces fields in the preview.
    return { ok:true, projection:p.projection }
  }
}
