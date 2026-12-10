/**
 * `pnpm start`'s migrate step: `pnpm db:migrate`, with a safety net on production.
 *
 * When SNAPSHOT_DIR is set (production only: a sandbox drops it, server/lib/preview-env.ts) and the
 * deploy brings migrations the database hasn't run, it first copies the database to
 * <SNAPSHOT_DIR>/pre-migrate/<stamp>-<last tag>/ and counts every table's rows, then migrates, counts
 * again and writes report.json beside the copy. The app sends that report to the alerts channel
 * once it is up (announcePreMigrationReport in server/services/migration-guard-alert.ts).
 *
 * Exits with db:migrate's code, so a failed migration still fails the deploy and Railway keeps the
 * previous one serving.
 */
import Database from 'better-sqlite3'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

import '../lib/preview-env.js'
import {
  type PreMigrationReport,
  pendingMigrations,
  readJournal,
  rowDrops,
  tableRowCounts,
  writePreMigrationSnapshot,
  writeReport,
} from '../services/migration-guard.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = path.join(__dirname, '..', 'db', 'migrations')

function migrate(): number {
  const result = spawnSync('pnpm', ['db:migrate'], {stdio: 'inherit'})
  return result.status ?? 1
}

const snapshotDir = process.env.SNAPSHOT_DIR
const dbPath = process.env.CENTRAL_FLOCK_DB_PATH || './central-flock.db'

if (!snapshotDir || !fs.existsSync(dbPath)) process.exit(migrate())

const before = new Database(dbPath)
const pending = pendingMigrations(before, readJournal(MIGRATIONS))
if (pending.length === 0) {
  before.close()
  process.exit(migrate())
}

console.log(`migrate-guarded: ${pending.length} pending (${pending.join(', ')}); copying the database first`)
const folder = await writePreMigrationSnapshot(before, snapshotDir, pending)
const report: PreMigrationReport = {
  takenAt: new Date().toISOString(),
  migrations: pending,
  snapshot: folder,
  before: tableRowCounts(before),
  after: null,
  drops: [],
}
before.close()
writeReport(folder, report)
console.log(`migrate-guarded: copy written to ${folder}`)

const code = migrate()
if (code !== 0) {
  writeReport(folder, {...report, error: `db:migrate exited ${code}`})
  process.exit(code)
}

const after = new Database(dbPath)
report.after = tableRowCounts(after)
after.close()
report.drops = rowDrops(report.before, report.after)
writeReport(folder, report)
for (const d of report.drops) {
  console.warn(`migrate-guarded: ${d.table} had ${d.before} rows, now ${d.after ?? 'gone'}`)
}
console.log(`migrate-guarded: done; ${report.drops.length} table(s) lost rows`)
