import Database from 'better-sqlite3'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {migrate} from 'drizzle-orm/better-sqlite3/migrator'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

import {reportAlert} from './migration-guard-alert.js'
import {
  KEEP_PRE_MIGRATE,
  type PreMigrationReport,
  pendingMigrations,
  preMigrateRoot,
  readJournal,
  rowDrops,
  tableRowCounts,
  unannouncedReport,
  writePreMigrationSnapshot,
  writeReport,
} from './migration-guard.js'

vi.mock('./notify-me.js', () => ({sendAlert: vi.fn()}))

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
      path.join(preMigrateRoot(dir), `2026-12-10-09${String(KEEP_PRE_MIGRATE + 1).padStart(2, '0')}-0066_x`),
    )
    expect(fs.readdirSync(preMigrateRoot(dir))).toHaveLength(KEEP_PRE_MIGRATE)
    const copy = new Database(path.join(last, 'central-flock.db'))
    expect(tableRowCounts(copy)).toEqual({people: 1})
    copy.close()
  })

  it('hands back the newest report until it is marked announced', async () => {
    const db = new Database(':memory:')
    const older = await writePreMigrationSnapshot(db, dir, ['0065_a'], new Date(2026, 11, 1))
    const newer = await writePreMigrationSnapshot(db, dir, ['0066_x'], new Date(2026, 11, 10))
    writeReport(older, report(older))
    writeReport(newer, report(newer))

    expect(unannouncedReport(dir)?.folder).toBe(newer)
    writeReport(newer, report(newer, {announced: true}))
    expect(unannouncedReport(dir)).toBeNull()
  })

  it('has nothing to announce before the first copy', () => {
    expect(unannouncedReport(dir)).toBeNull()
  })

  it('words the alert by outcome', () => {
    expect(reportAlert(report('/x')).level).toBe('info')
    const drop = reportAlert(report('/x', {drops: [{table: 'people', before: 2, after: null}]}))
    expect(drop.level).toBe('warning')
    expect(drop.text).toContain('people: 2 → table gone')
    expect(reportAlert(report('/x', {after: null, error: 'db:migrate exited 1'})).level).toBe('error')
  })
})
