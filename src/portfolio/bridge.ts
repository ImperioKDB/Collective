import { Worker } from 'node:worker_threads'
import type { Reply } from './contracts.ts'

type Pending = { resolve: (value: Reply) => void; timer: ReturnType<typeof setTimeout> }
const unavailable = (): Reply => ({ ok: false, status: 500, message: 'Workspace worker unavailable. Restart Collective.' })

// One worker owns the SQLite connection and disposable fixtures. A bounded
// single-flight request channel has no arbitrary commands or paths.
export class PortfolioBridge {
  #worker: Worker
  #pending?: Pending
  #closed = false

  constructor() {
    this.#worker = new Worker(new URL('./worker.ts', import.meta.url), { execArgv: [] })
    this.#worker.on('message', (reply: Reply) => {
      const p = this.#pending
      if (!p) return
      this.#pending = undefined
      clearTimeout(p.timer)
      p.resolve(reply)
    })
    this.#worker.on('error', () => this.#fail())
    this.#worker.on('exit', () => this.#fail())
  }
  #fail() {
    this.#closed = true
    const p = this.#pending
    this.#pending = undefined
    if (p) { clearTimeout(p.timer); p.resolve(unavailable()) }
  }
  request(kind: 'view' | 'action', action?: unknown): Promise<Reply> {
    if (this.#closed) return Promise.resolve(unavailable())
    if (this.#pending) return Promise.resolve({ ok: false, status: 409, message: 'Another workspace request is in progress.' })
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        this.#fail()
        void this.#worker.terminate()
      }, 45000)
      this.#pending = { resolve, timer }
      try { this.#worker.postMessage({ kind, action }) }
      catch { this.#fail(); void this.#worker.terminate() }
    })
  }
  close() {
    if (this.#closed) return
    this.#closed = true
    const p = this.#pending
    this.#pending = undefined
    if (p) { clearTimeout(p.timer); p.resolve(unavailable()) }
    try { this.#worker.postMessage({ kind: 'close' }) }
    catch { void this.#worker.terminate(); return }
    const timer = setTimeout(() => { void this.#worker.terminate() }, 45000)
    timer.unref()
    this.#worker.once('exit', () => clearTimeout(timer))
  }
}
