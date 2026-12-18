import Database from 'better-sqlite3'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {migrate} from 'drizzle-orm/better-sqlite3/migrator'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {describe, expect, it} from 'vitest'

// Every PR test environment starts from an empty database, so the migrations alone must build the
// whole schema. Until 2026-11 they could not: 0022 and 0042 failed on an empty database, and the
// `schedules` table plus three columns had reached production outside migrations.

const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations')

function columns(db: Database.Database, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as {name: string}[]).map((c) => c.name)
}

describe('migrations on an empty database', () => {
  it('apply cleanly and build the tables production has', () => {
    const db = new Database(':memory:')
    migrate(drizzle(db), {migrationsFolder: MIGRATIONS})

    const tables = (db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as {name: string}[]).map(
      (t) => t.name,
    )
    expect(tables).toEqual(expect.arrayContaining(['people', 'messages', 'drafts', 'schedules', 'generated_passages']))
    expect(tables).not.toContain('nursery_schedules')
    expect(columns(db, 'messages')).not.toContain('group_id')
    expect(columns(db, 'calendar_print_pages')).toContain('hide_normal_schedule_footer')
    expect(columns(db, 'calendar_print_pages')).toContain('title_at_top')
    expect(columns(db, 'normal_schedule_items')).toContain('hidden')
    expect(columns(db, 'calendar_print_day_overrides')).toContain('show_normal_schedule_label')
    expect(columns(db, 'people')).toContain('display_first_name_only')
    expect(columns(db, 'special_music_performers')).toContain('display_first_name_only')
    db.close()
  })
})

// A copy of the migrations folder that stops before `tag`, so a test can load data the way production had it.
function migrationsBefore(tag: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-migrations-'))
  fs.cpSync(MIGRATIONS, dir, {recursive: true})
  const journalPath = path.join(dir, 'meta', '_journal.json')
  const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {entries: {tag: string}[]}
  journal.entries = journal.entries.slice(
    0,
    journal.entries.findIndex((e) => e.tag === tag),
  )
  fs.writeFileSync(journalPath, JSON.stringify(journal))
  return dir
}

describe('0066 service_records latest recorder ON DELETE SET NULL', () => {
  it('keeps every record and edit, and lets a recorder be deleted', () => {
    const db = new Database(':memory:')
    db.pragma('foreign_keys = ON')
    const before = migrationsBefore('0066_service_records_recorder_set_null')
    migrate(drizzle(db), {migrationsFolder: before})
    fs.rmSync(before, {recursive: true, force: true})

    db.exec(`
      INSERT INTO service_times (id, name, day_of_week, time) VALUES (1, 'Sunday Morning', 0, '10:30');
      INSERT INTO recorders (id, name, token) VALUES (7, 'Usher', 'tok-7');
      INSERT INTO service_records (id, service_time_id, service_date, attendance, latest_recorder_id, latest_recorder_name)
        VALUES (3, 1, '2026-12-06', 120, 7, 'Usher'), (4, 1, '2026-12-13', 95, NULL, NULL);
      INSERT INTO service_record_edits (id, service_record_id, recorder_id, recorder_name, attendance, kind, adjustment, client_edit_id)
        VALUES (10, 3, 7, 'Usher', 119, 'tally', 1, 'c-10'), (11, 3, 7, 'Usher', 120, 'tally', 1, 'c-11'),
               (12, 4, NULL, 'Admin', 95, 'correction', NULL, NULL);
    `)
    const recordsBefore = db.prepare('SELECT * FROM service_records ORDER BY id').all()
    const editsBefore = db.prepare('SELECT * FROM service_record_edits ORDER BY id').all()

    migrate(drizzle(db), {migrationsFolder: MIGRATIONS})

    expect(db.prepare('SELECT * FROM service_records ORDER BY id').all()).toEqual(recordsBefore)
    expect(db.prepare('SELECT * FROM service_record_edits ORDER BY id').all()).toEqual(editsBefore)
    const fk = (
      db.prepare('PRAGMA foreign_key_list(service_records)').all() as {from: string; on_delete: string}[]
    ).find((k) => k.from === 'latest_recorder_id')
    expect(fk?.on_delete).toBe('SET NULL')
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])

    db.prepare('DELETE FROM recorders WHERE id = 7').run()
    expect(
      db.prepare('SELECT latest_recorder_id, latest_recorder_name FROM service_records WHERE id = 3').get(),
    ).toEqual({
      latest_recorder_id: null,
      latest_recorder_name: 'Usher',
    })
    expect(db.prepare('SELECT COUNT(*) AS n FROM service_record_edits WHERE recorder_id IS NULL').get()).toEqual({n: 3})
    db.close()
  })
})
