import { DatabaseSync, backup } from 'node:sqlite'
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, openSync, rmSync, copyFileSync, constants } from 'node:fs'
import { apply, command, status, verdict, type Input, type Project } from './domain.ts'

type Row = {
  project: string
  version: number
  at: string
  body: string
  snapshot: string
  session: string
}
const hash = (body: string) => createHash('sha256').update(body).digest('hex')
const schema = `
 CREATE TABLE projects(id TEXT PRIMARY KEY, worktree TEXT UNIQUE NOT NULL) STRICT;
 CREATE TABLE revisions(
   project TEXT NOT NULL REFERENCES projects(id), version INTEGER NOT NULL CHECK(version>0),
   at TEXT NOT NULL, operation TEXT NOT NULL, session TEXT NOT NULL,
   result TEXT, body TEXT NOT NULL CHECK(json_valid(body)), snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
   checksum TEXT NOT NULL, PRIMARY KEY(project,version), UNIQUE(project,operation), UNIQUE(project,result)
 ) STRICT;
 CREATE TRIGGER immutable_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'immutable'); END;
 CREATE TRIGGER immutable_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'immutable'); END;
 PRAGMA user_version=1;`

function decode(row: Row) {
  return {
    project: row.project,
    version: row.version,
    at: row.at,
    data: JSON.parse(row.snapshot) as Project,
  }
}
function validate(db: DatabaseSync) {
  if (db.prepare('PRAGMA user_version').get()?.user_version !== 1) throw Error('unsupported schema')
  if (
    db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' ||
    db.prepare('PRAGMA foreign_key_check').get()
  )
    throw Error('invalid database')
  const heads = new Map<string, number>()
  for (const row of db.prepare('SELECT * FROM revisions ORDER BY project,version').iterate()) {
    const project = String(row.project)
    if (
      row.version !== (heads.get(project) ?? 0) + 1 ||
      hash(
        JSON.stringify([
          row.project,
          row.version,
          row.at,
          row.operation,
          row.session,
          row.result,
          row.body,
          row.snapshot,
        ]),
      ) !== row.checksum
    )
      throw Error('damaged checkpoint')
    heads.set(project, Number(row.version))
  }
  if (db.prepare('SELECT count(*) AS n FROM projects').get()?.n !== heads.size)
    throw Error('incomplete project')
  return Object.fromEntries(heads)
}
function checkBackup(path: string) {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    return validate(db)
  } finally {
    db.close()
  }
}
export function restore(source: string, destination: string, knownHeads?: Record<string, number>) {
  checkBackup(source)
  copyFileSync(source, destination, constants.COPYFILE_EXCL)
  const restored = checkBackup(destination)
  const gap = knownHeads
    ? Object.entries(knownHeads)
        .filter(([key, v]) => !Object.hasOwn(restored, key) || restored[key] < v)
        .map(([project, version]) => ({
          project,
          known: version,
          recovered: Object.hasOwn(restored, project) ? restored[project] : 0,
        }))
    : null
  return { restored, gap }
}

export class MemoryStore {
  #db: DatabaseSync
  #session = randomUUID()
  constructor(path: string) {
    this.#db = new DatabaseSync(path)
    try {
      this.#db.exec(
        'PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL; PRAGMA busy_timeout=2000; PRAGMA trusted_schema=OFF;',
      )
      if (this.#db.prepare('PRAGMA user_version').get()?.user_version === 0) {
        if (this.#db.prepare('SELECT name FROM sqlite_master LIMIT 1').get())
          throw Error('unrecognized database')
        this.#db.exec('BEGIN IMMEDIATE;' + schema + 'COMMIT;')
      }
      validate(this.#db)
    } catch (err) {
      this.#db.close()
      throw err
    }
  }
  close() {
    this.#db.close()
  }
  async saveBackup(path: string) {
    closeSync(openSync(path, 'wx', 0o600))
    try {
      await backup(this.#db, path)
      return checkBackup(path)
    } catch (e) {
      rmSync(path, { force: true })
      throw e
    }
  }
  #current(project: string) {
    return this.#db
      .prepare('SELECT * FROM revisions WHERE project=? ORDER BY version DESC LIMIT 1')
      .get(project) as Row | undefined
  }
  #effective(row: Row) {
    const result = decode(row)
    if (row.session !== this.#session) {
      for (const obj of result.data.objectives)
        for (const t of obj.tasks) {
          if (t.owner && !t.resultId && !t.uncertain)
            t.uncertain = 'Interrupted session. Confirm external state before reassignment.'
        }
    }
    return result
  }
  read(project: string) {
    const row = this.#current(project)
    return row ? this.#effective(row) : undefined
  }
  history(project: string) {
    return (
      this.#db.prepare('SELECT * FROM revisions WHERE project=? ORDER BY version').all(project) as Row[]
    ).map((r) => ({ ...decode(r), event: JSON.parse(r.body) as Input }))
  }
  portfolio() {
    return this.#db
      .prepare('SELECT id FROM projects')
      .all()
      .map((r) => {
        const { data, version, at, project } = this.read(String(r.id))!
        return {
          project,
          name: data.name,
          priority: data.priority,
          version,
          at,
          next: data.next,
          objectives: data.objectives.map((o) => ({
            id: o.id,
            outcome: o.outcome,
            tasks: o.tasks.map((t) => {
              const [state, reason] = status(data, o, t)
              return {
                id: t.id,
                title: t.title,
                state,
                reason,
                owner: t.owner,
                criteria: t.criteria.map((c) => ({ id: c.id, verdict: verdict(t, c.id) })),
              }
            }),
          })),
        }
      })
      .sort((a, b) => a.priority - b.priority || a.project.localeCompare(b.project))
  }
  commit(input: Input) {
    const parsed = command.parse(input)
    const { project, expected, actor, operation, action } = parsed
    const body = JSON.stringify(parsed)
    const db = this.#db
    db.exec('BEGIN IMMEDIATE')
    try {
      const old = db
        .prepare('SELECT * FROM revisions WHERE project=? AND operation=?')
        .get(project, operation) as Row | undefined
      if (old) {
        if (old.body !== body) throw Error('operation conflict')
        db.exec('COMMIT')
        return decode(old)
      }
      const last = this.#current(project)
      if ((last?.version ?? 0) !== expected) throw Error('stale revision')
      const data = apply(last ? this.#effective(last).data : undefined, actor, action)
      if (!last) db.prepare('INSERT INTO projects VALUES (?,?)').run(project, data.worktree)
      const version = expected + 1,
        at = new Date().toISOString(),
        snapshot = JSON.stringify(data)
      const result = action.type === 'submit' ? action.resultId : null
      const fields = [project, version, at, operation, this.#session, result, body, snapshot] as const
      db.prepare('INSERT INTO revisions VALUES (?,?,?,?,?,?,?,?,?)').run(
        ...fields,
        hash(JSON.stringify(fields)),
      )
      db.exec('COMMIT')
      return { project, version, at, data }
    } catch (err) {
      if (db.isTransaction) db.exec('ROLLBACK')
      throw err
    }
  }
}
