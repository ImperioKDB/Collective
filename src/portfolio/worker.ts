import { parentPort, workerData } from 'node:worker_threads'
import { FixtureIntelligence, type FixtureProfile } from '../repository/intelligence.ts'
import { PortfolioService, WorkspaceSetupError } from './service.ts'
import type { Reply } from './contracts.ts'
import type { ObserveReply } from '../handoff/contracts.ts'

const port = parentPort
if (!port) throw Error('Local workspace worker required')
const profile: FixtureProfile = workerData?.profile === 'scale-2000' ? 'scale-2000' : 'standard'
let service: PortfolioService | undefined
let queue = Promise.resolve()
let closed = false
port.on('message', (message: { kind: 'view' | 'action' | 'observe' | 'close'; action?: unknown }) => {
  queue = queue.then(async () => {
    if (closed) return
    if (message.kind === 'close') {
      closed = true
      try { service?.close() } finally { port.close() }
      return
    }
    let result: Reply | ObserveReply
    try {
      service ??= await PortfolioService.create(new FixtureIntelligence(profile), profile === 'scale-2000'
        ? (project, phase, elapsedMs) => console.error('collective-scale-phase '+project+' '+phase+' '+elapsedMs.toFixed(3))
        : undefined)
      result = message.kind === 'view'
        ? { ok: true, view: service.view(), notice: '' }
        : message.kind === 'observe' ? (profile === 'standard' ? await service.observe(message.action) : {ok:false,status:409,message:'Scale qualification does not export handoffs.'}) : await service.execute(message.action)
    } catch (e) {
      const stage = e instanceof WorkspaceSetupError ? e.detail : 'workspace-request'
      result = { ok: false, status: 500, message: 'Disposable workspace unavailable (' + stage + '). Restart the local session.' }
    }
    port.postMessage(result)
  }).catch(() => {
    closed = true
    try { service?.close() } catch { /* no raw errors leave the worker */ }
    port.close()
  })
})
