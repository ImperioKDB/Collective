import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, cpus, freemem, tmpdir, totalmem } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { FixtureIntelligence, FixtureProfile } from '../../src/repository/intelligence.ts'
import { median } from './metrics.ts'

// Diagnostic only: compare the exact two already-tested collectors on the
// same machine. No browser, repository admission, new dependency or C10 verdict.
const versions = {
  before: { revision: 'c16134bdb48e4ee747550d467968807570788117', blob: 'c4afb076b74bc8afcccab670112a2e63c20298d5' },
  after: { revision: 'b7092710feb31d5ffcd4545f710c2b82fa53cbbf', blob: 'f8758a09654fda0a0ff092fb100003ba29250a55' },
} as const
type Version = keyof typeof versions
const root = fileURLToPath(new URL('../../', import.meta.url))
const self = fileURLToPath(import.meta.url)
const profiles = ['standard', 'scale-2000'] as const
const variant = (value: string | undefined): value is Version => value === 'before' || value === 'after'
const isProfile = (value: string | undefined): value is FixtureProfile => value === 'standard' || value === 'scale-2000'

function exactBlob(v: Version) {
  const { revision, blob } = versions[v]
  const resolved = execFileSync('git', ['rev-parse', revision + ':src/repository/intelligence.ts'], {
    cwd: root, encoding: 'utf8', timeout: 5000, windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  assert.equal(resolved, blob, 'Pinned collector blob differs')
  const bytes = execFileSync('git', ['cat-file', 'blob', blob], {
    cwd: root, timeout: 5000, maxBuffer: 128 * 1024, windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  assert.equal(createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex'), blob)
  return bytes
}

async function trial(version: Version, profile: FixtureProfile) {
  const code = exactBlob(version)
  const directory = mkdtempSync(join(tmpdir(), 'collective-comparison-'))
  let intel: FixtureIntelligence | undefined
  try {
    const path = join(directory, 'collector.mts')
    writeFileSync(path, code, { flag: 'wx' })
    const mod = await import(pathToFileURL(path).href) as { FixtureIntelligence: new (p: FixtureProfile) => FixtureIntelligence }
    intel = new mod.FixtureIntelligence(profile)
    const phases: { project: string; createMs: number; captureMs: number; files: number }[] = []
    for (const project of ['dashboard', 'waitlist']) {
      const start = performance.now()
      const fixture = intel.create(project)
      const created = performance.now()
      const result = await intel.capture(project, fixture.grant)
      const captured = performance.now()
      assert.ok(result.kind === 'observed' && result.source.state === 'clean', 'Capture unavailable or dirty')
      assert.equal(result.project, project)
      assert.equal(result.worktree, fixture.worktree)
      const files = readdirSync(fixture.root).filter(name => name !== '.git').length
      assert.equal(files, profile === 'standard' ? 4 : 2000)
      phases.push({ project, createMs: created - start, captureMs: captured - created, files })
    }
    const closeStart = performance.now()
    intel.close()
    intel = undefined
    return { version, profile, phases, createMs: phases.reduce((n,p)=>n+p.createMs,0),
      captureMs: phases.reduce((n,p)=>n+p.captureMs,0), cleanupMs: performance.now()-closeStart }
  } finally {
    try { intel?.close() } finally { rmSync(directory, { recursive: true, force: true }) }
  }
}
type Trial = Awaited<ReturnType<typeof trial>>
function cpuCounters() {
  return cpus().reduce((acc, cpu) => {
    const t=cpu.times
    return { idle:acc.idle+t.idle, total:acc.total+t.user+t.nice+t.sys+t.idle+t.irq }
  }, {idle:0,total:0})
}
async function hostSample() {
  const a=cpuCounters()
  await new Promise<void>(resolve=>setTimeout(resolve,500))
  const b=cpuCounters(), elapsed=b.total-a.total
  return { idleSampleBusyPercent: elapsed>0?Math.round(100*(1-(b.idle-a.idle)/elapsed)):null,
    freeMemoryMB:Math.round(freemem()/1e6) }
}
if (process.platform !== 'win32' || process.versions.node !== '24.24.0') throw Error('Pinned Windows Node 24.24.0 required.')
if (process.argv[2] === '--trial') {
  const v=process.argv[3], p=process.argv[4]
  if (!variant(v) || !isProfile(p) || process.argv.length!==5) throw Error('Invalid fixed trial.')
  // No paths, exception details or raw fixture data in the report.
  try { console.log(JSON.stringify(await trial(v,p))) }
  catch { console.log(JSON.stringify({version:v,profile:p,status:'FAIL'})); process.exitCode=1 }
} else {
  assert.equal(process.argv.length,2)
  console.log(JSON.stringify({diagnostic:'collector-comparison',versions,
    host:{logicalProcessors:availableParallelism(),totalMemoryMB:Math.round(totalmem()/1e6)},
    order:'ABBA per profile; distinct child process each trial; fixture creation and double capture measured separately; not C10'}))
  const rows: Trial[]=[]
  let failed=0
  for(const p of profiles) for(const v of ['before','after','after','before'] as const){
    const before=await hostSample(), start=performance.now()
    try {
      const raw=execFileSync(process.execPath,[self,'--trial',v,p],{
        cwd:root,encoding:'utf8',timeout:120000,maxBuffer:128*1024,windowsHide:true,
        stdio:['ignore','pipe','pipe'],
      })
      const row=JSON.parse(raw) as Trial
      assert.equal(row.version,v);assert.equal(row.profile,p)
      assert.ok(Number.isFinite(row.createMs)&&row.createMs>=0&&Number.isFinite(row.captureMs)&&row.captureMs>=0)
      rows.push(row)
      console.log(JSON.stringify({status:'COMPLETE',...row,childWallMs:performance.now()-start,hostBefore:before}))
    } catch {
      failed++
      console.log(JSON.stringify({status:'FAIL',version:v,profile:p,childWallMs:performance.now()-start,hostBefore:before}))
    }
  }
  const results=profiles.map(profile=>({profile,versions:(['before','after'] as const).map(version=>{
    const group=rows.filter(row=>row.profile===profile&&row.version===version)
    return {version,completed:group.length,medianCreateMs:group.length===2?median(group.map(r=>r.createMs)):null,
      medianCaptureMs:group.length===2?median(group.map(r=>r.captureMs)):null}
  })}))
  console.log(JSON.stringify({diagnostic:'collector-comparison',status:failed?'INCOMPLETE':'COMPLETE',results,
    note:'Diagnostic only. CPU sample is approximate idle load, not thermal or power telemetry. No release gate changed.'}))
  if(failed)process.exitCode=1
}
