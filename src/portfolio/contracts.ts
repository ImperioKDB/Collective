import { z } from 'zod'

const project = z.enum(['dashboard', 'waitlist'])
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/)
const note = z.string().trim().min(1).max(500)
const base = { project, expected: z.number().int().min(1).max(200) }
const target = { ...base, objective: id, task: id }
const task = z.strictObject({
  title: note,
  criteria: z.array(note).min(1).max(6),
  needs: z.array(z.number().int().min(0).max(5)).max(5),
  approval: z.boolean(),
})
export const actionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ ...base, kind: z.literal('priority'), priority: z.number().int().min(1).max(5) }),
  z.strictObject({ ...base, kind: z.literal('plan'), outcome: note, exclusions: note, tasks: z.array(task).min(1).max(6) }),
  z.strictObject({ ...base, kind: z.literal('refresh') }),
  z.strictObject({ ...base, kind: z.literal('revoke'), confirmed: z.literal(true) }),
  z.strictObject({ ...target, kind: z.literal('reconcile'), confirmed: z.literal(true), reason: note }),
  z.strictObject({ ...target, kind: z.literal('approve'), confirmed: z.literal(true), reason: note }),
  z.strictObject({ ...target, kind: z.literal('claim') }),
  z.strictObject({ ...target, kind: z.literal('interrupt'), reason: note }),
  z.strictObject({ ...target, kind: z.literal('submit'), summary: note }),
  z.strictObject({ ...target, kind: z.literal('report'), criterion: id, reference: note, result: z.enum(['pass', 'fail', 'unknown']) }),
  z.strictObject({ ...target, kind: z.literal('decide'), decision: z.enum(['accept', 'reject', 'reopen']), reason: note }),
])
export type Action = z.infer<typeof actionSchema>
export type TaskDraft = z.infer<typeof task>
export type ProjectId = z.infer<typeof project>
export type Source = { branch: string; head: string; fingerprint: string; state: 'clean' | 'dirty' | 'unknown' }
export type EvidenceView = { id: string; kind: 'claim' | 'review' | 'check'; result: 'pass' | 'fail' | 'unknown'; producer: string; by: string; source: string; artifact: string; reference: string; environment: string }
export type TaskView = {
  id: string; title: string; needs: string[]; approval: boolean; approved: boolean;
  state: string; reason: string; owner?: string; uncertain?: string; resultId?: string;
  summary?: string; decision?: string;
  criteria: { id: string; description: string; verdict: string; evidence: EvidenceView[] }[];
}
export type ObjectiveView = { id: string; outcome: string; exclusions: string; standard: string; tasks: TaskView[] }
export type HistoryView = { version: number; at: string; label: string; task?: string; reason?: string; source?: Source; accepted?: { criterion: string; verdict: string; evidence: EvidenceView[] }[] }
export type ProjectView = {
  id: ProjectId; name: string; priority: number; version: number; at: string;
  access: 'available' | 'revoked'; source?: Source; capturedAt?: string;
  objectives: ObjectiveView[]; history: HistoryView[]; next: { label: string; state: string; objective?: string; task?: string };
}
export type Workspace = { projects: ProjectView[]; scope: 'disposable-fixtures' }
export type Reply = { ok: true; view: Workspace; notice: string } | { ok: false; status: 400 | 409 | 500; message: string; view?: Workspace }
