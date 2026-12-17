// Use an isolated database and synthetic identifiers. No repository is opened.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MemoryStore, restore } from './store.ts'
import type { Input } from './domain.ts'
const root = mkdtempSync(join(tmpdir(), 'collective-demo-'))
const path = join(root, 'memory.sqlite')
let db = new MemoryStore(path)
try {
  for (const [index, project] of ['dashboard', 'waitlist'].entries()) {
    const send = (action: Input['action'], actor = 'founder') => {
      const expected = db.read(project)?.version ?? 0
      db.commit({ project, actor, expected, operation: 'step-' + expected, action })
    }
    send({ type: 'create', name: project, priority: index + 1, worktree: 'synthetic-' + project })
    send({
      type: 'plan',
      id: 'change',
      outcome: 'Review ' + project,
      standard: 'baseline-1',
      exclusions: 'No publication',
      tasks: [
        {
          id: 'review',
          title: 'Verify keyboard navigation',
          approval: index === 1,
          criteria: [{ id: 'focus', description: 'Every control has visible focus' }],
        },
      ],
    })
    send({
      type: 'capture',
      source: { state: 'clean', branch: 'demo', head: 'a'.repeat(40), fingerprint: 'b'.repeat(64) },
      next: 'Inspect evidence',
    })
    if (index === 0) send({ type: 'claim', objective: 'change', task: 'review' }, 'worker')
  }
  const copy = join(root, 'backup.sqlite')
  const versions = await db.saveBackup(copy)
  db.close()
  db = new MemoryStore(path)
  console.table(
    db.portfolio().map((p) => {
      const t = p.objectives[0].tasks[0]
      return { project: p.name, checkpoint: p.version, status: t.state, next: t.reason }
    }),
  )
  console.log('Isolated restore:', restore(copy, join(root, 'restored.sqlite'), versions))
} finally {
  db.close()
  rmSync(root, { recursive: true, force: true })
}
