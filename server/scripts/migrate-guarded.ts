/**
 * `pnpm start`'s migrate step: `pnpm db:migrate`, with a safety net on production.
 *
 * When SNAPSHOT_DIR is set (production only: a sandbox drops it, server/lib/preview-env.ts) and the
 * deploy brings migrations the database hasn't run, it first copies the database to
 * <SNAPSHOT_DIR>/pre-migrate/<stamp>-<last tag>/ and counts every table's rows, then migrates, counts
 * again and writes report.json beside the copy. The app sends that report to the alerts channel
 * once it is up (announcePreMigrationReports in server/services/migration-guard-alert.ts). A failed
 * migrate is alerted from here instead, because that deploy never boots.
 *
 * Exits with db:migrate's code, so a failed migration still fails the deploy and Railway keeps the
 * previous one serving.
 */
import Database from 'better-sqlite3'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

import {deliverAlert} from '../lib/alert-delivery.js'
import {previewEnvironmentName} from '../lib/preview-env.js'
import {
  type PreMigrationReport,
  pendingMigrations,
  readJournal,
  recentFailure,
  reportAlert,
  rowDrops,
  tableRowCounts,
  writePreMigrationSnapshot,
  writeReport,
} from '../services/migration-guard.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = path.join(__dirname, '..', 'db', 'migrations')

// Settings straight from the table: the app's settings module would load the whole database module,
// whose boot work expects this deploy's schema, which a failed migrate has just rolled back.
function readSettingFrom(file: string): (key: string) => string {
  return (key) => {
    const db = new Database(file, {fileMustExist: true})
    try {
      const row = db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as {value: string} | undefined
      return row?.value ?? ''
    } catch {
      return ''
    } finally {
      db.close()
    }
  }
}

// Short retries: the deploy waits on this process. The fallbacks (Mattermost hook, text) still apply.
const FAILURE_RETRY_DELAYS_MS = [10_000, 30_000]

function migrate(): number {
  const result = spawnSync('pnpm', ['db:migrate'], {stdio: 'inherit'})
  return result.status ?? 1
}

const snapshotDir = process.env.SNAPSHOT_DIR
const dbPath = process.env.CENTRAL_FLOCK_DB_PATH || './central-flock.db'

// A PR environment's database holds only seed data. When a branch's migrations no longer fit it (one
// was renumbered after its base merged, so the history this database ran is gone), start it afresh
// and let the start-up seed fill it again. Never staging: it shares the preview path but holds a copy
// of real data.
const preview = previewEnvironmentName()
if (preview && preview !== 'staging') {
  let code = migrate()
  if (code !== 0 && fs.existsSync(dbPath)) {
    console.warn(`[migrate] ${preview}: migrations failed on the seed database; starting it afresh`)
    for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) fs.rmSync(file, {force: true})
    code = migrate()
  }
  process.exit(code)
}

if (!snapshotDir || !fs.existsSync(dbPath)) process.exit(migrate())

const before = new Database(dbPath)
const pending = pendingMigrations(before, readJournal(MIGRATIONS))
if (pending.length === 0) {
  before.close()
  process.exit(migrate())
}

const retry = recentFailure(snapshotDir, pending)
let folder: string
let report: PreMigrationReport
if (retry) {
  // Railway restarting the failed start: the rolled-back database matches the copy already taken.
  before.close()
  folder = retry.folder
  report = {...retry.report, error: undefined, announced: undefined}
  console.log(`migrate-guarded: retrying ${pending.join(', ')}; reusing the copy in ${folder}`)
} else {
  console.log(`migrate-guarded: ${pending.length} pending (${pending.join(', ')}); copying the database first`)
  folder = await writePreMigrationSnapshot(before, snapshotDir, pending)
  report = {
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
}

const code = migrate()
if (code !== 0) {
  // A retry keeps the first attempt's takenAt, so the retry window doesn't slide with each restart.
  const failed: PreMigrationReport = {...report, error: `db:migrate exited ${code}`}
  if (retry?.report.announced) {
    writeReport(folder, {...failed, announced: true})
    console.log('migrate-guarded: failed again; already alerted')
    process.exit(code)
  }
  writeReport(folder, failed)
  const sent = await deliverAlert(reportAlert(failed), readSettingFrom(dbPath), FAILURE_RETRY_DELAYS_MS)
  // Unsent, the app announces it at its next successful boot.
  if (sent) writeReport(folder, {...failed, announced: true})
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
