import Database from 'better-sqlite3'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {migrate} from 'drizzle-orm/better-sqlite3/migrator'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

import {announcePreMigrationReports} from './migration-guard-alert.js'
import {
  KEEP_PRE_MIGRATE,
  type PreMigrationReport,
  pendingMigrations,
  preMigrateRoot,
  readJournal,
  recentFailure,
  reportAlert,
  rowDrops,
  tableRowCounts,
  unannouncedReports,
  writePreMigrationSnapshot,
  writeReport,
} from './migration-guard.js'

const {sendAlert} = vi.hoisted(() => ({sendAlert: vi.fn()}))
vi.mock('./notify-me.js', () => ({sendAlert}))

const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations')

let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migration-guard-'))
})
afterEach(() => {
  fs.rmSync(dir, {recursive: true, force: true})
})

describe('pendingMigrations', () => {
  const journal = readJournal(MIGRATIONS)

  it('lists every migration for a database Drizzle has never migrated', () => {
    const db = new Database(':memory:')
    expect(pendingMigrations(db, journal)).toEqual(journal.map((e) => e.tag))
  })

  it("agrees with Drizzle's migrator: nothing after a full run, the last one when its ledger row is gone", () => {
    const db = new Database(path.join(dir, 'db.sqlite'))
    migrate(drizzle(db), {migrationsFolder: MIGRATIONS})
    expect(pendingMigrations(db, journal)).toEqual([])

    db.prepare(
      `DELETE FROM __drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM __drizzle_migrations)`,
    ).run()
    expect(pendingMigrations(db, journal)).toEqual([journal.at(-1)!.tag])
    db.close()
  })
})

describe('row counts', () => {
  it('counts ordinary tables, skipping the ledger and the quotes index', () => {
    const db = new Database(':memory:')
    db.exec(`
      CREATE TABLE people (id INTEGER PRIMARY KEY);
      CREATE TABLE "odd name" (id INTEGER);
      CREATE TABLE __drizzle_migrations (id INTEGER);
      CREATE VIRTUAL TABLE quotes_fts USING fts5(body);
      INSERT INTO people VALUES (1), (2);
      INSERT INTO "odd name" VALUES (1);
    `)
    expect(tableRowCounts(db)).toEqual({'odd name': 1, people: 2})
  })

  it('reports tables that shrank or vanished, not ones that grew or appeared', () => {
    expect(rowDrops({a: 5, b: 3, c: 2, d: 1}, {a: 5, b: 1, d: 9, e: 4})).toEqual([
      {table: 'b', before: 3, after: 1},
      {table: 'c', before: 2, after: null},
    ])
  })
})

describe('pre-migration copies and reports', () => {
  const report = (folder: string, extra: Partial<PreMigrationReport> = {}): PreMigrationReport => ({
    takenAt: '2026-12-10T12:00:00Z',
    migrations: ['0066_x'],
    snapshot: folder,
    before: {people: 2},
    after: {people: 2},
    drops: [],
    ...extra,
  })

  it('copies the database into its own folder and keeps only the newest few', async () => {
    const db = new Database(':memory:')
    db.exec(`CREATE TABLE people (id INTEGER); INSERT INTO people VALUES (1)`)
    let last = ''
    for (let i = 0; i < KEEP_PRE_MIGRATE + 2; i++) {
      last = await writePreMigrationSnapshot(db, dir, ['0066_x'], new Date(2026, 11, 10, 9, i))
    }
    expect(last).toBe(
      path.join(preMigrateRoot(dir), `2026-12-10-09${String(KEEP_PRE_MIGRATE + 1).padStart(2, '0')}00-0066_x`),
    )
    expect(fs.readdirSync(preMigrateRoot(dir))).toHaveLength(KEEP_PRE_MIGRATE)
    const copy = new Database(path.join(last, 'central-flock.db'))
    expect(tableRowCounts(copy)).toEqual({people: 1})
    copy.close()
  })

  // A failed deploy's report, then the fix-forward deploy's: both must be heard, oldest first.
  async function failedThenFixed() {
    const db = new Database(':memory:')
    const failed = await writePreMigrationSnapshot(db, dir, ['0066_x'], new Date(2026, 11, 10, 9))
    const fixed = await writePreMigrationSnapshot(db, dir, ['0066_x'], new Date(2026, 11, 10, 10))
    writeReport(failed, report(failed, {after: null, error: 'db:migrate exited 1'}))
    writeReport(fixed, report(fixed))
    return {failed, fixed}
  }

  it('hands back every unsent report, oldest first, until each is marked announced', async () => {
    const {failed, fixed} = await failedThenFixed()
    expect(unannouncedReports(dir).map((r) => r.folder)).toEqual([failed, fixed])
    writeReport(failed, report(failed, {error: 'db:migrate exited 1', announced: true}))
    expect(unannouncedReports(dir).map((r) => r.folder)).toEqual([fixed])
  })

  it('has nothing to announce before the first copy', () => {
    expect(unannouncedReports(dir)).toEqual([])
  })

  it('sends each unsent report in order and marks only the ones delivered', async () => {
    const {failed, fixed} = await failedThenFixed()
    sendAlert.mockReset()
    sendAlert.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    announcePreMigrationReports(dir)
    await vi.waitFor(() => expect(sendAlert).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(unannouncedReports(dir).map((r) => r.folder)).toEqual([fixed]))
    expect(sendAlert.mock.calls.map(([a]) => a.level)).toEqual(['error', 'info'])
    expect(unannouncedReports(dir).some((r) => r.folder === failed)).toBe(false)
  })

  it('never reuses a folder, even within the same second', async () => {
    const db = new Database(':memory:')
    const at = new Date(2026, 11, 10, 9, 30, 15)
    const first = await writePreMigrationSnapshot(db, dir, ['0066_x'], at)
    const second = await writePreMigrationSnapshot(db, dir, ['0066_x'], at)
    expect(second).toBe(`${first}-2`)
  })

  it("treats a recent failure of the same migrations as Railway's restart, and nothing else", async () => {
    const db = new Database(':memory:')
    const folder = await writePreMigrationSnapshot(db, dir, ['0066_x'], new Date(2026, 11, 10, 9))
    const takenAt = new Date(2026, 11, 10, 9).toISOString()
    const soon = new Date(2026, 11, 10, 9, 5)
    const later = new Date(2026, 11, 10, 9, 20)

    writeReport(folder, report(folder, {takenAt, after: null, error: 'db:migrate exited 1'}))
    expect(recentFailure(dir, ['0066_x'], soon)?.folder).toBe(folder)
    expect(recentFailure(dir, ['0066_x'], later)).toBeNull()
    expect(recentFailure(dir, ['0066_x', '0067_y'], soon)).toBeNull()

    writeReport(folder, report(folder, {takenAt, after: null}))
    expect(recentFailure(dir, ['0066_x'], soon)?.folder).toBe(folder)

    writeReport(folder, report(folder, {takenAt}))
    expect(recentFailure(dir, ['0066_x'], soon)).toBeNull()
  })

  it('words the alert by outcome', () => {
    expect(reportAlert(report('/x')).level).toBe('info')
    const drop = reportAlert(report('/x', {drops: [{table: 'people', before: 2, after: null}]}))
    expect(drop.level).toBe('warning')
    expect(drop.text).toContain('people: 2 → table gone')
    expect(reportAlert(report('/x', {after: null, error: 'db:migrate exited 1'})).level).toBe('error')
    const interrupted = reportAlert(report('/x', {after: null}))
    expect(interrupted.level).toBe('warning')
    expect(interrupted.title).toBe('Migrations interrupted; outcome unknown')
  })
})
