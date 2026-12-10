import type Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

// Production's safety net around `db:migrate` (RUNBOOK → "Migrations that drop or rebuild tables").
// Before a deploy applies new migrations, server/scripts/migrate-guarded.ts copies the database into
// <SNAPSHOT_DIR>/pre-migrate/<stamp>/ and counts every table's rows; after the migrations it counts
// again and writes report.json beside the copy. Once the app is up, announcePreMigrationReport()
// sends that report to the alerts channel (start-up can't: the outbound clients need the app).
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
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`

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
  const folder = path.join(root, `${stampOf(now)}-${migrations.at(-1) ?? 'none'}`)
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

/** The newest report not yet sent to the alerts channel, with its folder. */
export function unannouncedReport(snapshotDir: string): {folder: string; report: PreMigrationReport} | null {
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
  return report.announced ? null : {folder, report}
}
