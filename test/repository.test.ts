import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, linkSync, lstatSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { FixtureIntelligence, type Capture, type Observation, type Checkpoint, type ResumeInputs } from '../src/repository/intelligence.ts'
import { MemoryStore } from '../src/memory/store.ts'
import type { Input } from '../src/memory/domain.ts'

const ready: ResumeInputs = { ownership: 'clear', prerequisitesReady: true, approvalRequired: false, approved: false }
const digest = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')
const observed = (result: Capture): Observation => {
  assert.equal(result.kind, 'observed', JSON.stringify(result))
  if (result.kind !== 'observed') throw Error('observation required')
  return result
}
function setup(t: TestContext) {
  const intel = new FixtureIntelligence()
  t.after(() => intel.close())
  const a = intel.create('dashboard')
  return { intel, a, capture: () => intel.capture(a.project, a.grant) }
}
// Test-only fixture mutations; none of these commands are exposed by the collector.
function git(root: string, ...args: string[]) {
  const home = dirname(root)
  return execFileSync('git', ['-c', 'core.hooksPath=' + join(home, 'no-hooks'),
    '-c', 'core.fsmonitor=false', '-c', 'core.autocrlf=false', '-c', 'commit.gpgSign=false',
    '-c', 'user.name=Collective Fixture', '-c', 'user.email=fixture@example.invalid', ...args], {
    cwd: root, encoding: 'utf8', timeout: 5000, maxBuffer: 65536, windowsHide: true,
    env: { PATH: process.env.PATH ?? '', ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot ?? 'C:\\Windows' } : {}),
      HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home, GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: join(home, 'empty-config'), GIT_ATTR_NOSYSTEM: '1',
      GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: '' },
  })
}
function tree(root: string) {
  const parts: unknown[] = []
  function walk(dir: string, rel: string) {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name), key = rel + '/' + name, stat = lstatSync(path)
      assert.ok(!stat.isSymbolicLink())
      parts.push([key, stat.mode, stat.mtimeMs, stat.size])
      if (stat.isDirectory()) walk(path, key)
      else parts.push(digest(readFileSync(path)))
    }
  }
  walk(root, '')
  return digest(JSON.stringify(parts))
}

test('C01 two fixture projects stay separate and read-only; outside scope denied', async t => {
  const { intel, a, capture } = setup(t), b = intel.create('waitlist')
  const before = [tree(a.root), tree(b.root)]
  const x = observed(await capture()), y = observed(await intel.capture(b.project, b.grant))
  assert.equal(x.source.state, 'clean')
  assert.equal(y.source.state, 'clean')
  assert.notEqual(x.worktree, y.worktree)
  assert.notEqual(x.source.fingerprint, y.source.fingerprint)
  assert.equal(x.project, a.project)
  assert.equal(y.project, b.project)
  assert.deepEqual(await intel.capture(b.project, a.grant), { kind: 'denied', reason: 'scope' })
  assert.deepEqual(await intel.capture(a.root, a.grant), { kind: 'denied', reason: 'scope' })
  assert.equal(JSON.stringify(x).includes(a.root), false)
  assert.equal(JSON.stringify(x).includes(a.grant), false)
  assert.equal(JSON.stringify(x).includes('synthetic status.txt'), false)
  assert.deepEqual([tree(a.root), tree(b.root)], before)
})

test('C04 unchanged status and HEAD cannot hide changed unstaged bytes', async t => {
  const { intel, a, capture } = setup(t)
  const base = observed(await capture())
  writeFileSync(join(a.root, 'status.txt'), 'aaaa\n')
  const one = observed(await capture())
  const flags = git(a.root, 'status', '--porcelain=v1', '-z', '--untracked-files=all')
  writeFileSync(join(a.root, 'status.txt'), 'bbbb\n')
  const two = observed(await capture())
  assert.equal(git(a.root, 'status', '--porcelain=v1', '-z', '--untracked-files=all'), flags)
  assert.equal(one.source.head, two.source.head)
  assert.equal(one.source.state, 'dirty')
  assert.equal(two.source.state, 'dirty')
  assert.notEqual(one.source.fingerprint, two.source.fingerprint)
  assert.deepEqual(await intel.resume(a.project, a.grant, base, ready), { action: 'refresh', reason: 'dirty-worktree' })
})

test('C04 staged and untracked changes affect the evidence key', async t => {
  const { a, capture } = setup(t)
  const base = observed(await capture())
  const path = join(a.root, 'status.txt')
  writeFileSync(path, 'stage one\n')
  git(a.root, 'add', '--', 'status.txt')
  const one = observed(await capture())
  const flags = git(a.root, 'status', '--porcelain=v1', '-z', '--untracked-files=all')
  writeFileSync(path, 'stage two\n')
  git(a.root, 'add', '--', 'status.txt')
  // Keep worktree bytes the same for the two mixed staged/unstaged captures.
  writeFileSync(path, 'worktree\n')
  const two = observed(await capture())
  writeFileSync(path, 'stage one\n')
  git(a.root, 'add', '--', 'status.txt')
  writeFileSync(path, 'worktree\n')
  const three = observed(await capture())
  assert.equal(one.source.state, 'dirty')
  assert.match(flags, /M  status\.txt/)
  assert.equal(two.source.head, three.source.head)
  assert.notEqual(two.source.fingerprint, three.source.fingerprint)
  assert.notEqual(base.source.fingerprint, one.source.fingerprint)
  writeFileSync(join(a.root, 'notes.txt'), 'untracked one\n')
  const four = observed(await capture())
  writeFileSync(join(a.root, 'notes.txt'), 'untracked two\n')
  const five = observed(await capture())
  assert.notEqual(three.source.fingerprint, four.source.fingerprint)
  assert.notEqual(four.source.fingerprint, five.source.fingerprint)
})

test('C04 clean new HEAD and changed standard or lockfile invalidate earlier evidence', async t => {
  const { intel, a, capture } = setup(t)
  const base = observed(await capture())
  writeFileSync(join(a.root, 'package-lock.json'), 'different synthetic lock\n')
  const dirty = observed(await capture())
  assert.notEqual(dirty.source.fingerprint, base.source.fingerprint)
  git(a.root, 'add', '--', 'package-lock.json')
  git(a.root, 'commit', '-qm', 'synthetic change')
  const next = observed(await capture())
  assert.equal(next.source.state, 'clean')
  assert.notEqual(next.source.head, base.source.head)
  assert.deepEqual(await intel.resume(a.project, a.grant, base, ready), { action: 'refresh', reason: 'stale-evidence' })
  assert.deepEqual(await intel.resume(a.project, a.grant, next, ready, 'standard-2'), { action: 'refresh', reason: 'stale-evidence' })
})

test('C04 missing required artifact and disconnected root are not fresh', async t => {
  const { intel, a, capture } = setup(t)
  const base = observed(await capture())
  unlinkSync(join(a.root, 'artifact.txt'))
  assert.deepEqual(await capture(), { kind: 'unknown', reason: 'artifact-missing' })
  assert.deepEqual(await intel.resume(a.project, a.grant, base, ready), { action: 'refresh', reason: 'artifact-missing' })
  const moved = a.root + '-disconnected'
  renameSync(a.root, moved)
  assert.equal((await capture()).kind, 'unknown')
  renameSync(moved, a.root)
})

test('C04 competing capture and mutation between samples fail closed', async t => {
  const { a, capture } = setup(t)
  const pending = capture()
  assert.deepEqual(await capture(), { kind: 'unknown', reason: 'busy' })
  writeFileSync(join(a.root, 'status.txt'), 'changed between samples\n')
  assert.deepEqual(await pending, { kind: 'unknown', reason: 'changed-during-scan' })
  assert.equal(observed(await capture()).source.state, 'dirty')
})

test('C06 revocation fences an in-flight observation and future resume', async t => {
  const { intel, a, capture } = setup(t)
  const base = observed(await capture())
  const pending = capture()
  assert.equal(intel.revoke(a.project, a.grant), true)
  assert.deepEqual(await pending, { kind: 'denied', reason: 'scope' })
  assert.deepEqual(await capture(), { kind: 'denied', reason: 'scope' })
  assert.deepEqual(await intel.resume(a.project, a.grant, base, { ...ready, ownership: 'uncertain' }), { action: 'deny', reason: 'scope' })
})

test('C06 unknown filenames and fake secret contents do not leave the collector', async t => {
  const { a, capture } = setup(t)
  writeFileSync(join(a.root, '.env'), 'FAKE_KEY=synthetic-only-secret')
  const result = await capture()
  assert.deepEqual(result, { kind: 'unknown', reason: 'unsupported' })
  assert.equal(JSON.stringify(result).includes('synthetic-only-secret'), false)
  assert.equal(JSON.stringify(result).includes('.env'), false)
})

test('C06 junctions and replaced Git metadata are refused', async t => {
  const { intel, a, capture } = setup(t), b = intel.create('waitlist')
  const link = join(a.root, 'notes.txt')
  symlinkSync(b.root, link, 'junction')
  assert.deepEqual(await capture(), { kind: 'unknown', reason: 'unsupported' })
  rmSync(link, { recursive: true, force: true })
  const meta = join(a.root, '.git')
  renameSync(meta, join(a.root, '.git-original'))
  symlinkSync(join(b.root, '.git'), meta, 'junction')
  assert.equal((await capture()).kind, 'unknown')
})

test('C06 unsupported config, index locks and oversized files stay unknown', async t => {
  const { a, capture } = setup(t)
  const config = join(a.root, '.git', 'config')
  const baseline = readFileSync(config)
  appendFileSync(config, '\n[alias]\n  example = status\n')
  assert.deepEqual(await capture(), { kind: 'unknown', reason: 'unsupported' })
  writeFileSync(config, baseline)
  const lock = join(a.root, '.git', 'index.lock')
  writeFileSync(lock, '')
  assert.deepEqual(await capture(), { kind: 'unknown', reason: 'unsupported' })
  unlinkSync(lock)
  writeFileSync(join(a.root, 'notes.txt'), Buffer.alloc(65537))
  assert.deepEqual(await capture(), { kind: 'unknown', reason: 'limit' })
})

test('resume priority is scope, ownership, freshness, dependencies, approval, review', async t => {
  const { intel, a, capture } = setup(t), b = intel.create('waitlist')
  const base = observed(await capture()), other = observed(await intel.capture(b.project, b.grant))
  assert.deepEqual(await intel.resume(a.project, a.grant, other, { ...ready, ownership: 'uncertain' }), { action: 'deny', reason: 'scope' })
  assert.deepEqual(await intel.resume(a.project, a.grant, base, { ...ready, ownership: 'active' }), { action: 'pause', reason: 'reconcile-owner' })
  assert.deepEqual(await intel.resume(a.project, a.grant, base, { ...ready, prerequisitesReady: false, approvalRequired: true }), { action: 'wait_dependencies', reason: 'prerequisites' })
  assert.deepEqual(await intel.resume(a.project, a.grant, base, { ...ready, approvalRequired: true }), { action: 'wait_approval', reason: 'approval' })
  assert.deepEqual(await intel.resume(a.project, a.grant, base, { ...ready, approvalRequired: true, approved: true }), { action: 'review', reason: 'fresh-match' })
  writeFileSync(join(a.root, 'status.txt'), 'dirty\n')
  assert.deepEqual(await intel.resume(a.project, a.grant, base, { ...ready, ownership: 'uncertain', prerequisitesReady: false }), { action: 'pause', reason: 'reconcile-owner' })
  assert.deepEqual(await intel.resume(a.project, a.grant, base, { ...ready, prerequisitesReady: false, approvalRequired: true }), { action: 'refresh', reason: 'dirty-worktree' })
})

test('C04 trusted checkpoint survives memory-store reopen and stale acceptance is retained only in history', async t => {
  const { intel, a, capture } = setup(t)
  const dir = mkdtempSync(join(tmpdir(), 'collective-intel-memory-'))
  const path = join(dir, 'memory.db')
  let store = new MemoryStore(path)
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }) })
  const base = observed(await capture())
  let op = 0
  const send = (action: Input['action'], actor = 'founder') => store.commit({
    project: a.project, actor, operation: 'op-' + ++op, expected: store.read(a.project)?.version ?? 0, action,
  })
  send({ type: 'create', name: a.project, worktree: a.worktree, priority: 1 })
  send({ type: 'plan', id: 'change', outcome: 'Review synthetic status', exclusions: 'No publication', standard: base.standard,
    tasks: [{ id: 'review', title: 'Review status', criteria: [{ id: 'check', description: 'Synthetic check' }] }] })
  send({ type: 'capture', source: base.source, next: 'Review fixture' })
  const target = { objective: 'change', task: 'review' }
  const artifact = digest('synthetic artifact')
  send({ type: 'claim', ...target }, 'worker')
  send({ type: 'submit', ...target, resultId: 'result-1', artifact, summary: 'Synthetic result' }, 'worker')
  send({ type: 'evidence', ...target, proof: { id: 'proof-1', criterion: 'check', producer: 'worker', source: base.source.fingerprint, artifact, kind: 'check', result: 'pass', reference: 'synthetic-check', environment: 'fixture' } }, 'reviewer')
  send({ type: 'decide', ...target, decision: 'accept', reason: 'Fixture evidence' })
  store.close()
  store = new MemoryStore(path)
  const saved = store.read(a.project)!
  const captured = store.history(a.project).find(row => row.event.action.type === 'capture')!
  assert.ok(saved.data.source)
  const checkpoint: Checkpoint = { project: saved.project, worktree: saved.data.worktree,
    standard: saved.data.objectives[0].standard, observedAt: captured.at, source: saved.data.source }
  assert.deepEqual(await intel.resume(a.project, a.grant, checkpoint, ready), { action: 'review', reason: 'fresh-match' })
  writeFileSync(join(a.root, 'status.txt'), 'changed after acceptance\n')
  assert.deepEqual(await intel.resume(a.project, a.grant, checkpoint, ready), { action: 'refresh', reason: 'dirty-worktree' })
  const refresh = await intel.refreshForMemory(a.project, a.grant, checkpoint)
  assert.equal(refresh.kind, 'update')
  if (refresh.kind !== 'update') throw Error('memory update required')
  send(refresh.action)
  assert.equal(store.portfolio()[0].objectives[0].tasks[0].state, 'blocked')
  assert.equal(store.history(a.project).at(-2)?.data.objectives[0].tasks[0].decision, 'accept')
})

test('C04 incomplete observation invalidates accepted memory without inventing a new revision', async t => {
  const { intel, a, capture } = setup(t)
  const dir = mkdtempSync(join(tmpdir(), 'collective-intel-unknown-'))
  const store = new MemoryStore(join(dir, 'memory.db'))
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }) })
  const base = observed(await capture())
  let op = 0
  const send = (action: Input['action'], actor = 'founder') => store.commit({
    project: a.project, actor, operation: 'op-' + ++op, expected: store.read(a.project)?.version ?? 0, action,
  })
  send({ type: 'create', name: a.project, worktree: a.worktree, priority: 1 })
  send({ type: 'plan', id: 'change', outcome: 'Review fixture', exclusions: 'No publication', standard: base.standard,
    tasks: [{ id: 'review', title: 'Review', criteria: [{ id: 'check', description: 'Synthetic check' }] }] })
  send({ type: 'capture', source: base.source, next: 'Review fixture' })
  const target = { objective: 'change', task: 'review' }
  const artifact = digest('synthetic artifact')
  send({ type: 'claim', ...target }, 'worker')
  send({ type: 'submit', ...target, resultId: 'result-1', artifact, summary: 'Synthetic result' }, 'worker')
  send({ type: 'evidence', ...target, proof: { id: 'proof-1', criterion: 'check', producer: 'worker', source: base.source.fingerprint, artifact, kind: 'check', result: 'pass', reference: 'fixture', environment: 'fixture' } }, 'reviewer')
  send({ type: 'decide', ...target, decision: 'accept', reason: 'Fixture evidence' })
  unlinkSync(join(a.root, 'artifact.txt'))
  const refresh = await intel.refreshForMemory(a.project, a.grant, base)
  assert.equal(refresh.kind, 'update')
  if (refresh.kind !== 'update') throw Error('memory update required')
  assert.deepEqual(refresh.action.source, { ...base.source, state: 'unknown' })
  send(refresh.action)
  assert.equal(store.portfolio()[0].objectives[0].tasks[0].state, 'blocked')
  assert.equal(store.history(a.project).at(-2)?.data.objectives[0].tasks[0].decision, 'accept')
  assert.equal(store.read(a.project)?.data.source?.state, 'unknown')
  intel.revoke(a.project, a.grant)
  assert.deepEqual(await intel.refreshForMemory(a.project, a.grant, base), { kind: 'denied', reason: 'scope' })
})

test('C04 optimized capture preserves the exact legacy fingerprint inputs', async t => {
  const { a, capture } = setup(t)
  const legacyRecords = (s: string) => s === '' ? [] : s.slice(0, -1).split('\0')
  async function check() {
    const current = observed(await capture())
    const stages = legacyRecords(git(a.root, 'ls-files', '--stage', '-z'))
    const flags = legacyRecords(git(a.root, 'ls-files', '-v', '-z'))
    const changes = legacyRecords(git(a.root, 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'))
    const digests = readdirSync(a.root).sort().filter(n=>n!=='.git').map(n=>[n,digest(readFileSync(join(a.root,n)))])
    const expected = digest(JSON.stringify([a.project,a.worktree,'standard-1',current.source.head,stages,flags,changes,digests]))
    assert.equal(current.source.fingerprint,expected)
    assert.equal(current.source.state,changes.length?'dirty':'clean')
  }
  await check()
  writeFileSync(join(a.root,'status.txt'),'synthetic staged change\n')
  git(a.root,'add','--','status.txt')
  writeFileSync(join(a.root,'status.txt'),'synthetic unstaged change\n')
  writeFileSync(join(a.root,'notes.txt'),'synthetic untracked note\n')
  await check()
})

test('C06 optimized snapshots reject hidden index flags, hard links and same-byte replacement', async t => {
  const { a, capture } = setup(t)
  const baseline = observed(await capture())
  for(const flag of ['assume-unchanged','skip-worktree']){
    git(a.root,'update-index','--'+flag,'--','status.txt')
    assert.deepEqual(await capture(),{kind:'unknown',reason:'unsupported'})
    git(a.root,'update-index','--no-'+flag,'--','status.txt')
    assert.equal(observed(await capture()).source.fingerprint,baseline.source.fingerprint)
  }
  const notes=join(a.root,'notes.txt')
  linkSync(join(a.root,'artifact.txt'),notes)
  assert.deepEqual(await capture(),{kind:'unknown',reason:'unsupported'})
  unlinkSync(notes)
  const statusPath=join(a.root,'status.txt'),sameBytes=readFileSync(statusPath)
  const pending=capture()
  renameSync(statusPath,join(dirname(a.root),'retained-status.txt'))
  writeFileSync(statusPath,sameBytes)
  assert.deepEqual(await pending,{kind:'unknown',reason:'changed-during-scan'})
  assert.equal(observed(await capture()).source.fingerprint,baseline.source.fingerprint)
})
