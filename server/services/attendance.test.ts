import Database from 'better-sqlite3'
import {eq} from 'drizzle-orm'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {migrate} from 'drizzle-orm/better-sqlite3/migrator'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'

// Built from the migrations, not the schema: production's constraints come from the migrations, and
// migration 0034 left out the ON DELETE SET NULL that the schema declares for latest_recorder_id.
const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../db/migrations')
const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const attendance = await import('./attendance.js')

type Db = ReturnType<typeof drizzle<typeof schema>>
let db: Db

beforeEach(() => {
  const conn = new Database(':memory:')
  conn.pragma('foreign_keys = ON')
  db = drizzle(conn, {schema})
  migrate(db, {migrationsFolder: MIGRATIONS})
  holder.db = db
})

function makeRecorder(name: string, token: string) {
  return db.insert(schema.recorders).values({name, token}).returning().get()
}

function makeRecord(recorderId: number, recorderName: string) {
  const svc = db.insert(schema.serviceTimes).values({name: 'Sunday AM', dayOfWeek: 0, time: '10:00'}).returning().get()
  return db
    .insert(schema.serviceRecords)
    .values({
      serviceTimeId: svc.id,
      serviceDate: '2026-11-29',
      attendance: 80,
      latestRecorderId: recorderId,
      latestRecorderName: recorderName,
    })
    .returning()
    .get()
}

describe('deleteRecorder', () => {
  it('deletes a recorder still named as a record’s latest, keeping the record and its name', () => {
    const rec = makeRecorder('Example Usher', 'tok-1')
    const record = makeRecord(rec.id, rec.name)
    expect(attendance.deleteRecorder(rec.id)).toEqual({ok: true})
    expect(db.select().from(schema.recorders).all()).toHaveLength(0)
    const after = db.select().from(schema.serviceRecords).where(eq(schema.serviceRecords.id, record.id)).get()
    expect(after?.latestRecorderId).toBeNull()
    expect(after?.latestRecorderName).toBe('Example Usher')
  })

  it('still refuses a recorder with edits, and says to retire it', () => {
    const rec = makeRecorder('Example Usher', 'tok-2')
    const record = makeRecord(rec.id, rec.name)
    db.insert(schema.serviceRecordEdits)
      .values({
        serviceRecordId: record.id,
        recorderId: rec.id,
        recorderName: rec.name,
        attendance: 80,
        clientEditId: 'edit-1',
      })
      .run()
    expect(() => attendance.deleteRecorder(rec.id)).toThrow('retire it instead')
    expect(db.select().from(schema.serviceRecords).get()?.latestRecorderId).toBe(rec.id)
  })
})
