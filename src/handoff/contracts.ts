import { z } from 'zod'
import type { HandoffProjection, Freshness } from './projection.ts'

const project = z.enum(['dashboard', 'waitlist'])
export const observeSchema = z.strictObject({ project, expected: z.number().int().min(1).max(200) })
const previewId = z.string().regex(/^[0-9a-f]{64}$/)
const checkpointId = z.string().regex(/^(?:dashboard|waitlist)-v[1-9][0-9]{0,2}$/)
export const shareSchema = z.strictObject({ previewId, confirmed: z.literal(true) })
export const readSchema = z.discriminatedUnion('method', [
  z.strictObject({ method: z.literal('get_checkpoint'), arguments: z.strictObject({ checkpointId: checkpointId.optional() }) }),
  z.strictObject({ method: z.literal('compare_revision'), arguments: z.strictObject({ checkpointId }) }),
])
export type ObserveReply = { ok: true; projection: HandoffProjection } | Failure
export type Failure = { ok: false; status: 400 | 403 | 409 | 500; message: string; reason?: 'changed' | 'unavailable' }
export type ReadRequest = z.infer<typeof readSchema>
export type Preview = { previewId: string; projection: HandoffProjection; markdown: string; expiresAt: number }
export type Grant = { token: string; origin: string; expiresAt: number; checkpointId: string }
export type BrowserReply =
  | { ok: true; preview: Preview }
  | { ok: true; markdown: string; filename: string }
  | { ok: true; grant: Grant }
  | { ok: true; revoked: true }
  | Failure
export type ReadReply = { ok: true; projection: HandoffProjection } |
  { ok: true; comparison: { checkpointId: string; result: Freshness; reason: string; checkedAt: string } } | Failure
