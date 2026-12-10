import type Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

import type {Alert} from '../lib/alert-delivery.js'

// Production's safety net around `db:migrate` (RUNBOOK → "Migrations that drop or rebuild tables").
// Before a deploy applies new migrations, server/scripts/migrate-guarded.ts copies the database into
// <SNAPSHOT_DIR>/pre-migrate/<stamp>/ and counts every table's rows; after the migrations it counts
// again and writes report.json beside the copy. A failed migrate is alerted by the script itself (the
// new deploy never boots); otherwise, once the app is up, announcePreMigrationReports() sends every
// report not yet sent.
//
// The copies live in their own folder so the nightly snapshot never overwrites one and the nightly
// pruning (db-snapshot.ts) never counts them. Only the newest KEEP_PRE_MIGRATE are kept.

export const KEEP_PRE_MIGRATE = 5
const LEDGER = '__drizzle_migrations'

export interface JournalEntry {
  tag: string
  when: number
}

export interface RowDrop {
  table: string
  before: number
  after: number | null // null: the table is gone
}

export interface PreMigrationReport {
  takenAt: string
  migrations: string[]
  snapshot: string
  before: Record<string, number>
  after: Record<string, number> | null // null: the migrations failed
  drops: RowDrop[]
  error?: string
  announced?: boolean
}

export function readJournal(migrationsFolder: string): JournalEntry[] {
  const journal = JSON.parse(fs.readFileSync(path.join(migrationsFolder, 'meta', '_journal.json'), 'utf8')) as {
    entries: JournalEntry[]
  }
  return journal.entries
}

// Drizzle's migrator applies every journal entry newer than the newest `created_at` in its ledger
// (it stores each entry's `when` there), so the same comparison tells which ones it is about to run.
export function pendingMigrations(sqlite: Database.Database, journal: JournalEntry[]): string[] {
  const hasLedger = sqlite.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(LEDGER)
  if (!hasLedger) return journal.map((e) => e.tag)
  const row = sqlite.prepare(`SELECT max(created_at) AS last FROM ${LEDGER}`).get() as {last: number | null}
  const last = Number(row.last ?? 0)
  return journal.filter((e) => e.when > last).map((e) => e.tag)
}

// Every ordinary table except SQLite's own, Drizzle's ledger and the quotes full-text index (rebuilt
// from `quotes`, and its shadow tables count index pages, not rows).
export function tableRowCounts(sqlite: Database.Database): Record<string, number> {
  const tables = sqlite
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table'
         AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'quotes_fts%' AND name <> ?
       ORDER BY name`,
    )
    .all(LEDGER) as {name: string}[]
  const counts: Record<string, number> = {}
  for (const {name} of tables) {
    const quoted = `"${name.replace(/"/g, '""')}"`
    counts[name] = (sqlite.prepare(`SELECT count(*) AS n FROM ${quoted}`).get() as {n: number}).n
  }
  return counts
}

/** Tables that lost rows or disappeared. New tables and growth are fine. */
export function rowDrops(before: Record<string, number>, after: Record<string, number>): RowDrop[] {
  const drops: RowDrop[] = []
  for (const [table, n] of Object.entries(before)) {
    if (!(table in after)) drops.push({table, before: n, after: null})
    else if (after[table] < n) drops.push({table, before: n, after: after[table]})
  }
  return drops
}

const pad = (n: number) => String(n).padStart(2, '0')
const stampOf = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`

export function preMigrateRoot(snapshotDir: string): string {
  return path.join(snapshotDir, 'pre-migrate')
}

/** Copies the database (not uploads: migrations never touch them) and prunes old copies. */
export async function writePreMigrationSnapshot(
  sqlite: Database.Database,
  snapshotDir: string,
  migrations: string[],
  now = new Date(),
): Promise<string> {
  const root = preMigrateRoot(snapshotDir)
  const base = path.join(root, `${stampOf(now)}-${migrations.at(-1) ?? 'none'}`)
  let folder = base
  for (let n = 2; fs.existsSync(folder); n++) folder = `${base}-${n}`
  fs.mkdirSync(folder, {recursive: true})
  const tmp = path.join(folder, 'central-flock.db.tmp')
  await sqlite.backup(tmp)
  fs.renameSync(tmp, path.join(folder, 'central-flock.db'))

  const kept = fs
    .readdirSync(root)
    .filter((name) => fs.existsSync(path.join(root, name, 'central-flock.db')))
    .sort()
  for (const old of kept.slice(0, -KEEP_PRE_MIGRATE)) fs.rmSync(path.join(root, old), {recursive: true, force: true})
  return folder
}

export function writeReport(folder: string, report: PreMigrationReport): void {
  const file = path.join(folder, 'report.json')
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(report, null, 2))
  fs.renameSync(`${file}.tmp`, file)
}

export interface StoredReport {
  folder: string
  report: PreMigrationReport
}

/**
 * Every report not yet sent to the alerts channel, oldest first. All of them, not only the newest: a
 * failed deploy's report is followed by the fix-forward deploy's, and both must be heard.
 */
export function unannouncedReports(snapshotDir: string): StoredReport[] {
  const root = preMigrateRoot(snapshotDir)
  if (!fs.existsSync(root)) return []
  return fs
    .readdirSync(root)
    .filter((name) => fs.existsSync(path.join(root, name, 'report.json')))
    .sort()
    .map((name) => {
      const folder = path.join(root, name)
      const report = JSON.parse(fs.readFileSync(path.join(folder, 'report.json'), 'utf8')) as PreMigrationReport
      return {folder, report}
    })
    .filter(({report}) => !report.announced)
}

export const RETRY_WINDOW_MS = 15 * 60_000

/**
 * The newest report when it is a failure (or an interrupted run) of these same migrations from the
 * last RETRY_WINDOW_MS:
 * Railway restarting the failed start. Such a retry reuses that copy (the failed migrate rolled back,
 * so the database is as it was) and doesn't alert again, so a restart loop can neither flood the
 * alerts channel nor push older copies out of the newest KEEP_PRE_MIGRATE.
 */
export function recentFailure(snapshotDir: string, migrations: string[], now = new Date()): StoredReport | null {
  const root = preMigrateRoot(snapshotDir)
  if (!fs.existsSync(root)) return null
  const newest = fs
    .readdirSync(root)
    .filter((name) => fs.existsSync(path.join(root, name, 'report.json')))
    .sort()
    .at(-1)
  if (!newest) return null
  const folder = path.join(root, newest)
  const report = JSON.parse(fs.readFileSync(path.join(folder, 'report.json'), 'utf8')) as PreMigrationReport
  const recent = now.getTime() - Date.parse(report.takenAt) < RETRY_WINDOW_MS
  const same = report.migrations.join(',') === migrations.join(',')
  // A report with no after-counts is a failure too: the run died mid-migrate (see reportAlert).
  const failed = Boolean(report.error) || report.after === null
  return failed && recent && same ? {folder, report} : null
}

export function reportAlert(report: PreMigrationReport): Alert {
  const migrations = report.migrations.join(', ')
  if (report.error) {
    return {
      level: 'error',
      title: 'Migrations failed on deploy',
      text: `${report.error}. The database was copied first, to ${report.snapshot}. Railway keeps the previous deploy serving.`,
      fields: [{title: 'Migrations', value: migrations}],
    }
  }
  if (report.after === null) {
    // Written before migrating and never finished: the process died mid-migrate (out of memory, the
    // deploy replaced). The migrations may or may not have committed, and nothing was counted after.
    return {
      level: 'warning',
      title: 'Migrations interrupted; outcome unknown',
      text: `The deploy stopped while migrating, before the row counts could be checked. Compare the database with the copy from just before, ${report.snapshot}.`,
      fields: [{title: 'Migrations', value: migrations}],
    }
  }
  if (report.drops.length) {
    const lines = report.drops.map((d) => `• ${d.table}: ${d.before} → ${d.after ?? 'table gone'}`)
    return {
      level: 'warning',
      title: 'Migrations removed rows',
      text: `Check that this was intended. The copy from just before is ${report.snapshot}.\n${lines.join('\n')}`,
      fields: [{title: 'Migrations', value: migrations}],
    }
  }
  return {
    level: 'info',
    title: 'Migrations applied; row counts match',
    text: `The database was copied first, to ${report.snapshot}.`,
    fields: [{title: 'Migrations', value: migrations}],
  }
}
