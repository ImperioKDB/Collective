import { DatabaseSync } from 'node:sqlite'
import { MemoryStore } from '../src/memory/store.ts'
import { writeSync } from 'node:fs'
const [path, when] = process.argv.slice(2)
const store = new MemoryStore(path)
const original = DatabaseSync.prototype.exec
function stop() {
  writeSync(1, 'checkpoint-' + when)
  process.kill(process.pid, 'SIGKILL')
}
DatabaseSync.prototype.exec = function (sql: string) {
  if (sql === 'COMMIT' && when === 'before') stop()
  original.call(this, sql)
  if (sql === 'COMMIT' && when === 'after') stop()
}
store.commit({
  project: 'demo',
  operation: 'kill',
  expected: 1,
  actor: 'user',
  action: {
    type: 'capture',
    source: { head: 'a'.repeat(40), fingerprint: 'b'.repeat(64), branch: 'main', state: 'clean' },
    next: 'Review',
  },
})
