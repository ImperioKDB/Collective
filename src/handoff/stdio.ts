import { request } from 'node:http'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { readSchema, type ReadRequest } from './contracts.ts'

// Dedicated local stdio adapter. It never opens SQLite, repositories, or
// provider connections. Its sole outbound destination is the exact IPv4
// loopback port authorized by the owner for the current disposable session.
const origin = process.env.COLLECTIVE_HANDOFF_ORIGIN ?? ''
const token = process.env.COLLECTIVE_HANDOFF_GRANT ?? ''
const match = /^http:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})$/.exec(origin)
const port = match ? Number(match[1]) : 0
const configured = port > 0 && port <= 65535 && /^[a-f0-9]{64}$/.test(token)
const unavailable = () => ({ ok:false, message:'Local handoff unavailable. Request a new owner-approved grant.' })
const MAX_RESPONSE = 1024 * 1024

async function callBroker(input: ReadRequest): Promise<unknown> {
  if (!configured) return unavailable()
  const body = JSON.stringify(input)
  return await new Promise(resolve => {
    let settled = false
    const finish = (value: unknown) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    // Explicit http.request: no DNS, redirect following, proxy resolution,
    // arbitrary URL, or caller-controlled request path.
    const req = request({
      hostname:'127.0.0.1', port, path:'/handoff/read', method:'POST',
      agent:false, headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),'X-Handoff-Grant':token},
    }, res => {
      const chunks: Buffer[] = []
      let count = 0
      if (res.statusCode !== 200) { res.destroy(); finish(unavailable()); return }
      res.on('data', chunk => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        count += buffer.length
        if (count > MAX_RESPONSE) { res.destroy(); finish(unavailable()); return }
        chunks.push(buffer)
      })
      res.on('end', () => {
        try { finish(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
        catch { finish(unavailable()) }
      })
      res.on('error', () => finish(unavailable()))
      res.on('aborted', () => finish(unavailable()))
    })
    const timer = setTimeout(() => { req.destroy(); finish(unavailable()) }, 12000)
    req.on('error', () => finish(unavailable()))
    req.end(body)
  })
}

const checkpoint = { type:'string' as const, pattern:'^(dashboard|waitlist)-v[1-9][0-9]{0,2}$' }
const server = new Server({ name:'collective-handoff', version:'0.1.0' }, { capabilities:{ tools:{} } })
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: configured ? [
    { name:'get_checkpoint', description:'Read the exact approved synthetic checkpoint. No execution authority.',
      inputSchema:{type:'object' as const,properties:{checkpointId:checkpoint},additionalProperties:false} },
    { name:'compare_revision', description:'Compare the approved checkpoint against the current local fixture.',
      inputSchema:{type:'object' as const,properties:{checkpointId:checkpoint},required:['checkpointId'],additionalProperties:false} },
  ] : [],
}))
server.setRequestHandler(CallToolRequestSchema, async req => {
  const parsed = readSchema.safeParse({method:req.params.name,arguments:req.params.arguments??{}})
  const result = configured && parsed.success ? await callBroker(parsed.data) : unavailable()
  const ok = typeof result === 'object' && result !== null && 'ok' in result && result.ok === true
  return { content:[{type:'text' as const,text:JSON.stringify(result)}], isError:!ok }
})
await server.connect(new StdioServerTransport())
