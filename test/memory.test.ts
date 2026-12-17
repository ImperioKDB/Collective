import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { MemoryStore, restore } from '../src/memory/store.ts'
import type { Input } from '../src/memory/domain.ts'

type Action = Input['action']
const create: Action = { type: 'create', name: 'Dashboard', worktree: 'local-1', priority: 2 }
const source = {
  head: 'a'.repeat(40),
  fingerprint: 'b'.repeat(64),
  branch: 'main',
  state: 'clean',
} as const
const capture: Action = { type: 'capture', source, next: 'Check focus' }
const task = {
  id: 'focus',
  title: 'Focus',
  criteria: [
    { id: 'keyboard', description: 'Tab order' },
    { id: 'outline', description: 'Visible focus' },
  ],
}
const plan: Action = {
  type: 'plan',
  id: 'ui',
  outcome: 'Usable dashboard',
  standard: 'design-v1',
  exclusions: 'No publish',
  tasks: [task, { ...task, id: 'review', approval: true, needs: ['focus'] }],
}
const target = { objective: 'ui', task: 'focus' }
const claim: Action = { type: 'claim', ...target }
const submit: Action = {
  type: 'submit',
  ...target,
  resultId: 'result-one',
  artifact: 'c'.repeat(64),
  summary: 'Attached',
}
const accept: Action = { type: 'decide', ...target, decision: 'accept', reason: 'Reviewed' }
const proof = (
  id: string,
  criterion: string,
  result: 'pass' | 'fail' = 'pass',
  kind: 'review' | 'claim' | 'check' = 'review',
): Action => ({
  type: 'evidence',
  ...target,
  proof: {
    id,
    criterion,
    source: source.fingerprint,
    artifact: 'c'.repeat(64),
    environment: 'fixture',
    reference: 'report-' + id,
    producer: 'worker',
    kind,
    result,
  },
})
function setup(t: TestContext, init = true) {
  const dir = mkdtempSync(join(tmpdir(), 'collective-memory-'))
  const file = join(dir, 'state.db')
  let db = new MemoryStore(file)
  t.after(() => {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  let op = 0
  const request = (action: Action, actor = 'user'): Input => ({
    project: 'demo',
    operation: 'op' + ++op,
    actor,
    expected: db.read('demo')?.version ?? 0,
    action,
  })
  const send = (a: Action, actor = 'user') => db.commit(request(a, actor))
  send(create)
  if (init) {
    send(plan)
    send(capture)
  }
  const result = () => {
    send(claim, 'worker')
    send(submit, 'worker')
  }
  const verified = () => {
    result()
    send(proof('p1', 'keyboard'), 'reviewer')
    send(proof('p2', 'outline'), 'reviewer')
  }
  return {
    get db() {
      return db
    },
    dir,
    file,
    send,
    request,
    result,
    verified,
    reopen() {
      db.close()
      db = new MemoryStore(file)
    },
    states() {
      return db.portfolio()[0].objectives[0].tasks.map((t) => t.state)
    },
  }
}
test('C02 refuses missing criteria, unknown dependencies and cycles atomically', (t) => {
  const f = setup(t, false)
  for (const tasks of [
    [{ ...task, criteria: [] }],
    [{ ...task, needs: ['unknown'] }],
    [
      { ...task, needs: ['b'] },
      { ...task, id: 'b', needs: ['focus'] },
    ],
  ]) {
    assert.throws(() => f.send({ ...plan, tasks }))
  }
  assert.equal(f.db.history('demo').length, 1)
})
test('C02 prerequisite and approval both gate the dependent task', (t) => {
  const f = setup(t)
  assert.deepEqual(f.states(), ['ready', 'pending'])
  assert.throws(() => f.send({ ...claim, task: 'review' }), /prerequisite/)
  f.verified()
  f.send(accept)
  assert.deepEqual(f.states(), ['done', 'awaiting_approval'])
  assert.throws(() => f.send({ ...claim, task: 'review' }), /approval/)
  const approve: Action = {
    type: 'approve',
    objective: 'ui',
    task: 'review',
    reason: 'Local review only',
  }
  assert.throws(() => f.send(approve, 'worker'), /owner/)
  f.send(approve)
  assert.deepEqual(f.states(), ['done', 'ready'])
  f.send({ ...accept, decision: 'reopen' })
  assert.deepEqual(f.states(), ['ready', 'pending'])
})
test('C03 persistent projects are isolated and ordered by priority', (t) => {
  const f = setup(t)
  f.db.commit({
    project: 'other',
    expected: 0,
    operation: 'op1',
    actor: 'user',
    action: { ...create, name: 'Other', worktree: 'local-2', priority: 1 },
  })
  f.reopen()
  assert.deepEqual(
    f.db.portfolio().map((p) => [p.project, p.objectives.length]),
    [
      ['other', 0],
      ['demo', 1],
    ],
  )
  assert.equal(f.db.read('demo')?.data.objectives[0].standard, 'design-v1')
  assert.throws(
    () =>
      f.db.commit({
        project: 'duplicate',
        expected: 0,
        operation: 'op1',
        actor: 'user',
        action: create,
      }),
    /UNIQUE/,
  )
})
for (const when of ['before', 'after'])
  test('C03 forced termination ' + when + ' commit', (t) => {
    const f = setup(t, false)
    const child = spawnSync(
      process.execPath,
      [fileURLToPath(new URL('crash-worker.ts', import.meta.url)), f.file, when],
      { timeout: 10000, encoding: 'utf8' },
    )
    assert.equal(child.stdout, 'checkpoint-' + when, child.stderr)
    assert.notEqual(child.status, 0)
    f.reopen()
    assert.equal(f.db.history('demo').length, when === 'before' ? 1 : 2)
    assert.equal(f.db.read('demo')?.data.next, when === 'before' ? undefined : 'Review')
  })
test('C03 isolated backup restores the exact version and reports gaps', async (t) => {
  const f = setup(t)
  const copy = join(f.dir, 'copy.db'),
    dest = join(f.dir, 'restore.db')
  assert.deepEqual(await f.db.saveBackup(copy), { demo: 3 })
  f.send(claim, 'worker')
  assert.deepEqual(restore(copy, dest, { demo: 4 }), {
    restored: { demo: 3 },
    gap: [{ project: 'demo', known: 4, recovered: 3 }],
  })
  const restored = new MemoryStore(dest)
  try {
    assert.equal(restored.history('demo').length, 3)
  } finally {
    restored.close()
  }
  assert.throws(() => restore(copy, f.file), /EEXIST/)
  await assert.rejects(f.db.saveBackup(copy), /EEXIST/)
  assert.equal(f.db.read('demo')?.version, 4)
})
test('C03 corrupted snapshot fails validation on reopen', async (t) => {
  const f = setup(t),
    path = join(f.dir, 'broken.db')
  await f.db.saveBackup(path)
  const corrupt = new DatabaseSync(path)
  corrupt.exec("DROP TRIGGER immutable_update; UPDATE revisions SET snapshot='{}' WHERE version=2")
  corrupt.close()
  assert.throws(() => new MemoryStore(path), /damaged/)
})
test('C05 two writers, stale version, retry and operation collision', (t) => {
  const f = setup(t),
    other = new MemoryStore(f.file)
  const a = f.request(claim, 'worker')
  try {
    const first = f.db.commit(a)
    assert.throws(() => other.commit({ ...a, actor: 'other', operation: 'contender' }), /stale/)
    assert.throws(
      () => other.commit({ ...a, actor: 'other', operation: 'contender', expected: first.version }),
      /Reconcile/,
    )
    assert.deepEqual(f.db.commit(a), first)
    assert.throws(() => f.db.commit({ ...a, actor: 'other' }), /conflict/)
    assert.equal(f.db.history('demo').length, 4)
  } finally {
    other.close()
  }
})
test('C05 interrupted owner remains blocked across restart until reconciled', (t) => {
  const f = setup(t)
  f.send(claim, 'worker')
  f.reopen()
  assert.equal(f.states()[0], 'blocked')
  assert.throws(() => f.send(submit, 'worker'))
  assert.throws(() => f.send(claim, 'other'))
  f.send({ type: 'release', ...target, reason: 'Checked no pending action' })
  f.send(claim, 'other')
  f.send({ type: 'interrupt', ...target, reason: 'Acknowledgement missing' })
  assert.throws(() => f.send(claim, 'worker'))
})
test('C05 duplicate result cannot be accepted after rejection and a new claim', (t) => {
  const f = setup(t)
  f.result()
  f.send({ ...accept, decision: 'reject' })
  f.send(claim, 'worker')
  assert.throws(() => f.send(submit, 'worker'), /UNIQUE/)
  assert.equal(f.states()[0], 'running')
})
test('C08 a claim, self-review, missing evidence or a conflict cannot close a task', (t) => {
  const f = setup(t)
  f.result()
  f.send(proof('a', 'keyboard', 'pass', 'claim'), 'worker')
  f.send(proof('b', 'outline'), 'worker')
  assert.throws(() => f.send(accept), /independent/)
  f.send(proof('c', 'keyboard'), 'reviewer')
  assert.throws(() => f.send(accept), /independent/)
  f.send(proof('d', 'outline'), 'reviewer')
  f.send(proof('e', 'outline', 'fail'), 'reviewer')
  assert.throws(() => f.send(accept), /independent/)
  f.send({ ...accept, decision: 'reject' })
  assert.equal(f.db.history('demo').at(-2)?.data.objectives[0].tasks[0].evidence.length, 5)
})
test('C08 stale source, wrong producer and duplicate evidence are refused', (t) => {
  const f = setup(t)
  f.result()
  const e = proof('a', 'keyboard')
  if (e.type !== 'evidence') throw Error()
  for (const invalid of [{ source: 'e'.repeat(64) }, { producer: 'other' }, { criterion: 'no' }]) {
    assert.throws(() => f.send({ ...e, proof: { ...e.proof, ...invalid } }, 'reviewer'))
  }
  f.send(e, 'reviewer')
  assert.throws(() => f.send(e, 'reviewer'), /duplicate/)
})
test('C08 source change reopens checks without erasing acceptance history', (t) => {
  const f = setup(t)
  f.verified()
  assert.throws(() => f.send(accept, 'worker'))
  f.send(accept)
  f.send({ ...capture, source: { ...source, state: 'dirty' } })
  assert.equal(f.states()[0], 'blocked')
  assert.equal(f.db.history('demo').at(-2)?.data.objectives[0].tasks[0].decision, 'accept')
})
test('C08 same revision but a different deliverable cannot be used as proof', (t) => {
  const f = setup(t)
  f.result()
  const e = proof('a', 'keyboard')
  if (e.type !== 'evidence') throw Error()
  assert.throws(
    () => f.send({ ...e, proof: { ...e.proof, artifact: 'd'.repeat(64) } }, 'reviewer'),
    /artifact mismatch/,
  )
  assert.equal(f.db.read('demo')?.data.objectives[0].tasks[0].evidence.length, 0)
})
