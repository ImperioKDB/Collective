import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, opendirSync, readSync, realpathSync, rmSync, writeFileSync, type Stats } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// P1.2 qualification harness only. No arbitrary path, command, repository import,
// network, browser route or MCP tool. A trusted local caller owns these fixtures.
// Not a sandbox against a malicious process running as the same OS user.
const projects = ['dashboard', 'waitlist'] as const
const files = ['artifact.txt', 'notes.txt', 'package-lock.json', 'quality.txt', 'status.txt']
export type FixtureProfile = 'standard' | 'scale-2000'
// Only a trusted qualification caller may select the fixed 2,000-file profile.
const scaleFiles = Array.from({length:1996},(_,i)=>'scale-'+String(i+1).padStart(4,'0')+'.txt')
const metadataDirs = new Set(['hooks', 'info', 'logs', 'logs/refs', 'logs/refs/heads', 'objects', 'objects/info', 'objects/pack', 'refs', 'refs/heads', 'refs/tags'])
const metadataFiles = new Set(['HEAD', 'config', 'index', 'COMMIT_EDITMSG', 'description', 'refs/heads/main', 'logs/HEAD', 'logs/refs/heads/main'])
const MAX_ENTRIES = 256
const MAX_FILE = 64 * 1024
const MAX_META_BYTES = 4 * 1024 * 1024
const MAX_SCAN_MS = 8000
const SCALE_ENTRIES = 8192
const SCALE_SCAN_MS = 30000
const SCALE_GIT_BUFFER = 512 * 1024
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
const stamp = (s: Stats) => ({ dev:s.dev, ino:s.ino, birthtimeMs:s.birthtimeMs, size:s.size, mtimeMs:s.mtimeMs, ctimeMs:s.ctimeMs, mode:s.mode, nlink:s.nlink })
type PathStamp = ReturnType<typeof stamp>
const identity = (s: Stats) => [s.dev, s.ino, s.birthtimeMs].join(':')
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

type UnknownReason = 'busy' | 'unsupported' | 'unavailable' | 'limit' | 'changed-during-scan' | 'artifact-missing'
class Refusal extends Error {
  readonly reason: UnknownReason
  constructor(reason: UnknownReason) { super(reason); this.reason = reason }
}
function requireThat(ok: unknown, reason: UnknownReason = 'unsupported'): asserts ok {
  if (!ok) throw new Refusal(reason)
}
function remaining(deadline: number) {
  const ms = Math.floor(deadline - performance.now())
  requireThat(ms > 0, 'limit')
  return ms
}
function statAt(path: string) {
  const s = lstatSync(path)
  requireThat(!s.isSymbolicLink() && realpathSync.native(path) === path)
  requireThat(s.isDirectory() || (s.isFile() && s.nlink === 1))
  return s
}
// For worktree files the caller brackets reads with complete validated pre/post
// snapshots. Other reads retain their own immediate pathname checks. In both
// cases an opened descriptor must match the allowed ordinary file BEFORE any
// bytes are read, and its identity, size, times, mode and link count must still
// match afterward. The pre/post snapshots also reject path replacement.
function readBounded(path: string, limit: number, deadline: number, expected?: PathStamp) {
  remaining(deadline)
  const before = expected ?? (() => {
    const s = statAt(path)
    requireThat(s.isFile())
    return stamp(s)
  })()
  requireThat(before.size <= limit, 'limit')
  const fd = openSync(path, constants.O_RDONLY | (process.platform === 'win32' ? 0 : (constants.O_NOFOLLOW ?? 0)))
  try {
    const opened = fstatSync(fd)
    requireThat(opened.isFile() && opened.nlink === 1 && same(before, stamp(opened)), 'changed-during-scan')
    const buf = Buffer.alloc(before.size + 1)
    let n = 0
    while (n < buf.length) {
      remaining(deadline)
      const got = readSync(fd, buf, n, buf.length - n, null)
      if (!got) break
      n += got
    }
    requireThat(n <= limit, 'limit')
    requireThat(n === before.size && same(before, stamp(fstatSync(fd))), 'changed-during-scan')
    if (!expected) requireThat(same(before, stamp(statAt(path))), 'changed-during-scan')
    return buf.subarray(0, n)
  } finally { closeSync(fd) }
}
function names(dir: string, deadline: number, maxEntries = MAX_ENTRIES) {
  const out: string[] = []
  const handle = opendirSync(dir)
  try {
    for (let entry = handle.readSync(); entry; entry = handle.readSync()) {
      remaining(deadline)
      requireThat(out.length < maxEntries, 'limit')
      out.push(entry.name)
    }
  } finally { handle.closeSync() }
  return out.sort()
}
function configIsSupported(config: string) {
  const lines = config.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  const allowed = /^(?:repositoryformatversion\s*=\s*0|bare\s*=\s*false|(?:filemode|logallrefupdates|symlinks|ignorecase|precomposeunicode)\s*=\s*(?:true|false))$/i
  return lines[0]?.toLowerCase() === '[core]' && lines.slice(1).every(l => allowed.test(l))
}

type Fixture = { project: string; root: string; rootIdentity: string; gitIdentity: string; worktree: string; grant: string | null }
export type Observation = {
  kind: 'observed'
  project: string
  worktree: string
  standard: string
  observedAt: string
  source: { branch: string; head: string; fingerprint: string; state: 'clean' | 'dirty' }
}
// Constructed by a trusted adapter from the local versioned memory store.
// This is not a public request/authentication contract.
export type Checkpoint = Omit<Observation, 'kind' | 'source'> & {
  source: Omit<Observation['source'], 'state'> & { state: 'clean' | 'dirty' | 'unknown' }
}
export type Capture = Observation | { kind: 'denied'; reason: 'scope' } | { kind: 'unknown'; reason: UnknownReason }
export type ResumeInputs = { ownership: 'clear' | 'active' | 'uncertain'; prerequisitesReady: boolean; approvalRequired: boolean; approved: boolean }
export type Resume = { action: 'deny' | 'pause' | 'refresh' | 'wait_dependencies' | 'wait_approval' | 'review'; reason: string }
const deny = (): Capture => ({ kind: 'denied', reason: 'scope' })
const unknown = (reason: UnknownReason): Capture => ({ kind: 'unknown', reason })
const records = (s: string) => {
  requireThat(s === '' || s.endsWith('\0'))
  return s === '' ? [] : s.slice(0, -1).split('\0')
}

export class FixtureIntelligence {
  #home = realpathSync.native(mkdtempSync(join(tmpdir(), 'collective-intel-')))
  #homeIdentity = identity(lstatSync(this.#home))
  #fixtures = new Map<string, Fixture>()
  #active = new Set<string>()
  #closed = false

  readonly #fileSet: Set<string>
  readonly #maxEntries: number
  readonly #scanMs: number
  readonly #gitBuffer: number
  readonly #profile: FixtureProfile

  constructor(profile: FixtureProfile = 'standard') {
    if (profile !== 'standard' && profile !== 'scale-2000') throw Error('invalid fixture profile')
    this.#profile = profile
    this.#fileSet = new Set(profile === 'scale-2000' ? [...files, ...scaleFiles] : files)
    this.#maxEntries = profile === 'scale-2000' ? SCALE_ENTRIES : MAX_ENTRIES
    this.#scanMs = profile === 'scale-2000' ? SCALE_SCAN_MS : MAX_SCAN_MS
    this.#gitBuffer = profile === 'scale-2000' ? SCALE_GIT_BUFFER : MAX_FILE
    mkdirSync(join(this.#home, 'no-hooks'))
    writeFileSync(join(this.#home, 'empty-config'), '')
  }

  #git(root: string, args: readonly string[], deadline: number, input?: string) {
    const env = {
      PATH: process.env.PATH ?? '',
      ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot ?? 'C:\\Windows' } : {}),
      HOME: this.#home, USERPROFILE: this.#home, XDG_CONFIG_HOME: this.#home,
      GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(this.#home, 'empty-config'),
      GIT_ATTR_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0',
      GIT_ALLOW_PROTOCOL: '', GIT_NO_REPLACE_OBJECTS: '1', LC_ALL: 'C',
    }
    return execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false',
      '-c', 'core.hooksPath=' + join(this.#home, 'no-hooks'), '-c', 'core.autocrlf=false',
      '-c', 'commit.gpgSign=false', ...args], {
      cwd: root, env, encoding: 'utf8', timeout: Math.min(this.#profile === 'scale-2000' ? 10000 : 2000, remaining(deadline)),
      maxBuffer: this.#gitBuffer, windowsHide: true, input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    })
  }

  // Setup writes only to a newly created synthetic repository. The returned
  // root is for fixture setup/tests, never part of a capture or resume result.
  create(project: string) {
    if (this.#closed || !projects.some(p => p === project) || this.#fixtures.has(project))
      throw Error('invalid fixture')
    requireThat(identity(statAt(this.#home)) === this.#homeIdentity)
    const root = join(this.#home, project)
    mkdirSync(root)
    const deadline = performance.now() + this.#scanMs
    this.#git(root, ['init', '-q', '--template=', '--object-format=sha1', '-b', 'main'], deadline)
    for (const name of files.filter(n => n !== 'notes.txt'))
      writeFileSync(join(root, name), project + ' synthetic ' + name + '\n')
    this.#git(root, ['add', '--', 'artifact.txt', 'package-lock.json', 'quality.txt', 'status.txt'], deadline)
    if (this.#profile === 'scale-2000') {
      // The generated files all have identical contents within this new fixture.
      // Stage their one blob in bulk, then materialize every distinct ordinary
      // file via Git. No prebuilt tree, omitted writes, links or cached capture.
      const blob = this.#git(root, ['hash-object','-w','--stdin'], deadline, project + ' generated synthetic scale data\n').trim()
      requireThat(/^[0-9a-f]{40}$/.test(blob))
      const index = scaleFiles.map(name => '100644 ' + blob + '\t' + name + '\0').join('')
      this.#git(root, ['update-index','-z','--index-info'], deadline, index)
      this.#git(root, ['checkout-index','--index','-z','--stdin'], deadline, scaleFiles.join('\0') + '\0')
      requireThat(records(this.#git(root, ['ls-files','-z'], deadline)).length === 2000)
    }
    this.#git(root, ['-c', 'user.name=Collective Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'synthetic baseline'], deadline)
    const f: Fixture = { project, root, rootIdentity: identity(statAt(root)),
      gitIdentity: identity(statAt(join(root, '.git'))), worktree: randomUUID(), grant: randomUUID() }
    this.#fixtures.set(project, f)
    return { project, root, worktree: f.worktree, grant: f.grant! }
  }

  #permitted(project: string, grant: string) {
    const f = this.#fixtures.get(project)
    return !this.#closed && f && f.grant !== null && f.grant === grant ? f : undefined
  }

  revoke(project: string, grant: string) {
    const f = this.#permitted(project, grant)
    if (!f) return false
    f.grant = null
    return true
  }

  #preflight(f: Fixture, deadline: number) {
    requireThat(identity(statAt(this.#home)) === this.#homeIdentity, 'unavailable')
    requireThat(identity(statAt(f.root)) === f.rootIdentity, 'unavailable')
    const git = join(f.root, '.git')
    const gs = statAt(git)
    requireThat(gs.isDirectory() && identity(gs) === f.gitIdentity, 'unavailable')
    requireThat(readBounded(join(this.#home, 'empty-config'), MAX_FILE, deadline).length === 0)
    requireThat(names(join(this.#home, 'no-hooks'), deadline).length === 0)
    const found = names(f.root, deadline, this.#maxEntries)
    const worktreeFiles: [string, PathStamp][] = []
    for (const name of found) {
      if (name === '.git') continue
      requireThat(this.#fileSet.has(name)) // Unknown paths are rejected before reading their contents.
      const s = statAt(join(f.root, name))
      requireThat(s.isFile())
      requireThat(s.size <= MAX_FILE, 'limit')
      worktreeFiles.push([name, stamp(s)])
    }
    let count = 0, bytes = 0
    const metadata: unknown[] = []
    const walk = (dir: string, rel: string) => {
      for (const name of names(dir, deadline, this.#maxEntries)) {
        requireThat(++count <= this.#maxEntries, 'limit')
        const key = rel ? rel + '/' + name : name
        const path = join(dir, name)
        const s = statAt(path)
        if (s.isDirectory()) {
          requireThat(metadataDirs.has(key) || /^objects\/[0-9a-f]{2}$/.test(key))
          metadata.push([key, stamp(s)])
          walk(path, key)
        } else {
          requireThat(metadataFiles.has(key) || /^objects\/[0-9a-f]{2}\/[0-9a-f]{38}$/.test(key))
          bytes += s.size
          requireThat(bytes <= MAX_META_BYTES, 'limit')
          metadata.push([key, stamp(s)])
        }
      }
    }
    walk(git, '')
    const config = readBounded(join(git, 'config'), MAX_FILE, deadline).toString('utf8')
    requireThat(configIsSupported(config))
    requireThat(readBounded(join(git, 'HEAD'), MAX_FILE, deadline).toString('utf8').trim() === 'ref: refs/heads/main')
    const head = readBounded(join(git, 'refs', 'heads', 'main'), MAX_FILE, deadline).toString('utf8').trim()
    requireThat(/^[0-9a-f]{40}$/.test(head))
    return { found, head, metadata, config, worktreeFiles }
  }

  #sample(f: Fixture, standard: string, deadline: number) {
    const pre = this.#preflight(f, deadline)
    // Reject nonordinary index entries and hidden worktree flags before status.
    // Read stage and flag together in one fixed read-only Git invocation.
    // 'H' is an ordinary cached entry; lowercase and other tags are refused.
    // Reconstruct the previous fingerprint inputs in the original order.
    const entries = records(this.#git(f.root, ['ls-files', '-v', '--stage', '-z'], deadline))
    const stages: string[] = [], flags: string[] = []
    const tracked = new Set<string>()
    for (const line of entries) {
      const match = /^H (?:100644|100755) [0-9a-f]{40} 0\t(.+)$/.exec(line)
      requireThat(match && this.#fileSet.has(match[1]) && !tracked.has(match[1]))
      tracked.add(match[1])
      stages.push(line.slice(2))
      flags.push('H ' + match[1])
    }
    const changes = records(this.#git(f.root, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'], deadline))
    const changedPaths = new Set<string>()
    for (const line of changes) {
      const name = line.slice(3)
      requireThat(/^(?:\?\?|[ MAD][ MAD]) $/.test(line.slice(0, 3)) && line.slice(0, 2) !== '  ' && this.#fileSet.has(name) && !changedPaths.has(name))
      changedPaths.add(name)
    }
    const digests = pre.worktreeFiles.map(([n, expected]) => [n, sha(readBounded(join(f.root, n), MAX_FILE, deadline, expected))])
    const post = this.#preflight(f, deadline)
    requireThat(same(pre, post), 'changed-during-scan')
    return { head: pre.head, artifact: pre.found.includes('artifact.txt'),
      state: changes.length ? 'dirty' as const : 'clean' as const,
      fingerprint: sha(JSON.stringify([f.project, f.worktree, standard, pre.head, stages, flags, changes, digests])),
      metadata: pre.metadata, worktreeFiles: pre.worktreeFiles }
  }

  async capture(project: string, grant: string, standard = 'standard-1'): Promise<Capture> {
    const f = this.#permitted(project, grant)
    if (!f) return deny()
    if (!/^[A-Za-z0-9_.-]{1,80}$/.test(standard)) return unknown('unsupported')
    if (this.#active.has(project)) return unknown('busy')
    this.#active.add(project)
    try {
      const deadline = performance.now() + this.#scanMs
      const first = this.#sample(f, standard, deadline)
      // Permit cancellation/revocation and a competing request between samples.
      await new Promise<void>(resolve => setImmediate(resolve))
      if (!this.#permitted(project, grant)) return deny()
      const second = this.#sample(f, standard, deadline)
      if (!this.#permitted(project, grant)) return deny()
      if (!same(first, second)) return unknown('changed-during-scan')
      if (!second.artifact) return unknown('artifact-missing')
      const observation: Observation = { kind: 'observed', project, worktree: f.worktree,
        standard, observedAt: new Date().toISOString(), source: {
          branch: 'main', head: second.head, fingerprint: second.fingerprint, state: second.state,
        } }
      Object.freeze(observation.source)
      Object.freeze(observation)
      return observation
    } catch (e) {
      // No exception messages, absolute paths, raw status or file contents cross this boundary.
      return unknown(e instanceof Refusal ? e.reason : 'unavailable')
    } finally { this.#active.delete(project) }
  }

  // Trusted memory adapter: retain the last observed identifiers on failure,
  // but mark them unknown, never as a fresh observation. Caller must commit
  // against the checkpoint's expected revision using MemoryStore's owner gate.
  async refreshForMemory(project: string, grant: string, checkpoint: Checkpoint, standard = 'standard-1'): Promise<
    { kind: 'denied'; reason: 'scope' } |
    { kind: 'update'; action: { type: 'capture'; source: Checkpoint['source']; next: string } }
  > {
    const fixture = this.#permitted(project, grant)
    if (!fixture || checkpoint.project !== project || checkpoint.worktree !== fixture.worktree)
      return { kind: 'denied', reason: 'scope' }
    const result = await this.capture(project, grant, standard)
    if (result.kind === 'denied' || !this.#permitted(project, grant))
      return { kind: 'denied', reason: 'scope' }
    if (result.kind === 'unknown')
      return { kind: 'update', action: { type: 'capture',
        source: { ...checkpoint.source, state: 'unknown' },
        next: 'Refresh and reconcile source: ' + result.reason } }
    return { kind: 'update', action: { type: 'capture', source: result.source,
      next: result.source.state === 'clean' ? 'Review current evidence' : 'Reconcile dirty worktree' } }
  }

  async resume(project: string, grant: string, checkpoint: Checkpoint, input: ResumeInputs, standard = 'standard-1'): Promise<Resume> {
    const f = this.#permitted(project, grant)
    if (!f || checkpoint.project !== project || checkpoint.worktree !== f.worktree)
      return { action: 'deny', reason: 'scope' }
    if (input.ownership !== 'clear') return { action: 'pause', reason: 'reconcile-owner' }
    const current = await this.capture(project, grant, standard)
    if (current.kind === 'denied' || !this.#permitted(project, grant)) return { action: 'deny', reason: 'scope' }
    if (current.kind === 'unknown') return { action: 'refresh', reason: current.reason }
    if (checkpoint.source.state === 'unknown') return { action: 'refresh', reason: 'incomplete-evidence' }
    if (checkpoint.source.state !== 'clean' || current.source.state !== 'clean')
      return { action: 'refresh', reason: 'dirty-worktree' }
    if (checkpoint.standard !== current.standard || checkpoint.source.branch !== current.source.branch || checkpoint.source.head !== current.source.head || checkpoint.source.fingerprint !== current.source.fingerprint)
      return { action: 'refresh', reason: 'stale-evidence' }
    if (!input.prerequisitesReady) return { action: 'wait_dependencies', reason: 'prerequisites' }
    if (input.approvalRequired && !input.approved) return { action: 'wait_approval', reason: 'approval' }
    return { action: 'review', reason: 'fresh-match' }
  }

  close() {
    if (this.#closed) return
    if (this.#active.size) throw Error('capture in progress')
    requireThat(identity(statAt(this.#home)) === this.#homeIdentity)
    this.#closed = true
    this.#fixtures.clear()
    rmSync(this.#home, { recursive: true, force: true })
  }
}
