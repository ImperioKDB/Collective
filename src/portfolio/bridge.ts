import { Worker } from 'node:worker_threads'
import type { Reply } from './contracts.ts'
import type { ObserveReply } from '../handoff/contracts.ts'
import type { FixtureProfile } from '../repository/intelligence.ts'
type WorkerReply = Reply | ObserveReply

type Pending = { resolve: (value: WorkerReply) => void; timer: ReturnType<typeof setTimeout> }
type WorkerFailure = 'startup' | 'exit' | 'timeout' | 'dispatch' | 'closed'
const unavailable = (reason: WorkerFailure): Reply => ({ ok: false, status: 500, message: 'Workspace worker unavailable (' + reason + '). Restart Collective.' })

// Windows main-thread process.env is case-insensitive, while the worker's
// private copy is case-sensitive. Normalize only the runtime variables the
// fixture harness needs; do not forward unrelated credentials or Git settings.
// Node docs: https://nodejs.org/api/process.html#processenv
export function workspaceEnvironment(source: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv {
  const result: NodeJS.ProcessEnv = {}
  const names = platform === 'win32' ? ['PATH', 'SystemRoot', 'TEMP', 'TMP'] : ['PATH', 'TMPDIR', 'TMP', 'TEMP']
  for (const name of names) {
    const value = source[name] ?? (platform === 'win32'
      ? Object.entries(source).find(([key, value]) => key.toLowerCase() === name.toLowerCase() && value !== undefined)?.[1]
      : undefined)
    if (value !== undefined) result[name] = value
  }
  return result
}

// One worker owns the SQLite connection and disposable fixtures. A bounded
// single-flight request channel has no arbitrary commands or paths.
export class PortfolioBridge {
  #worker: Worker
  #pending?: Pending
  #closed = false
  #failure: WorkerFailure = 'closed'
  readonly #timeout: number

  constructor(profile: FixtureProfile = 'standard') {
    if (profile !== 'standard' && profile !== 'scale-2000') throw Error('invalid fixture profile')
    this.#timeout = profile === 'scale-2000' ? 120000 : 45000
    this.#worker = new Worker(new URL('./worker.ts', import.meta.url), { execArgv: [], env: workspaceEnvironment(), workerData: { profile } })
    this.#worker.on('message', (reply: WorkerReply) => {
      const p = this.#pending
      if (!p) return
      this.#pending = undefined
      clearTimeout(p.timer)
      p.resolve(reply)
    })
    this.#worker.on('error', () => this.#fail('startup'))
    this.#worker.on('exit', () => this.#fail('exit'))
  }
  #fail(reason: WorkerFailure) {
    if (this.#closed) return
    this.#closed = true
    this.#failure = reason
    const p = this.#pending
    this.#pending = undefined
    if (p) { clearTimeout(p.timer); p.resolve(unavailable(reason)) }
  }
  request(kind: 'view' | 'action', action?: unknown): Promise<Reply>
  request(kind: 'observe', action: unknown): Promise<ObserveReply>
  request(kind: 'view' | 'action' | 'observe', action?: unknown): Promise<WorkerReply> {
    if (this.#closed) return Promise.resolve(unavailable(this.#failure))
    if (this.#pending) return Promise.resolve({ ok: false, status: 409, message: 'Another workspace request is in progress.' })
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        this.#fail('timeout')
        void this.#worker.terminate()
      }, this.#timeout)
      this.#pending = { resolve, timer }
      try { this.#worker.postMessage({ kind, action }) }
      catch { this.#fail('dispatch'); void this.#worker.terminate() }
    })
  }
  close() {
    if (this.#closed) return
    this.#fail('closed')
    try { this.#worker.postMessage({ kind: 'close' }) }
    catch { void this.#worker.terminate(); return }
    const timer = setTimeout(() => { void this.#worker.terminate() }, this.#timeout)
    timer.unref()
    this.#worker.once('exit', () => clearTimeout(timer))
  }
}
