import { parentPort } from 'node:worker_threads'
import { PortfolioService, WorkspaceSetupError } from './service.ts'
import type { Reply } from './contracts.ts'
import type { ObserveReply } from '../handoff/contracts.ts'

const port = parentPort
if (!port) throw Error('Local workspace worker required')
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
      service ??= await PortfolioService.create()
      result = message.kind === 'view'
        ? { ok: true, view: service.view(), notice: '' }
        : message.kind === 'observe' ? await service.observe(message.action) : await service.execute(message.action)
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
