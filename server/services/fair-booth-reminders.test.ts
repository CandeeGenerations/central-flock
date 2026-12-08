import Database from 'better-sqlite3'
import {generateSQLiteDrizzleJson, generateSQLiteMigration} from 'drizzle-kit/api'
import {eq} from 'drizzle-orm'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'

// Fair booth reminder Runs against an in-memory DB built from the current Drizzle schema, swapped in
// for the stub: a Run must never be sent twice, however the poller and "send now" interleave.
const holder = vi.hoisted(() => ({db: null as unknown, notified: [] as string[]}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))
vi.mock('./settings.js', () => ({getSetting: () => '', setSetting: () => {}}))
vi.mock('./message-queue.js', () => ({createJob: (messageId: number) => ({messageId})}))
vi.mock('./notify-me.js', () => ({
  sendNotifyMeText: async (message: string) => {
    holder.notified.push(message)
    return true
  },
}))

const reminders = await import('./fair-booth-reminders.js')
const fairBooth = await import('./fair-booth.js')

type Db = ReturnType<typeof drizzle<typeof schema>>
let db: Db
let ddl: string[]

beforeAll(async () => {
  ddl = await generateSQLiteMigration(await generateSQLiteDrizzleJson({}), await generateSQLiteDrizzleJson(schema))
})

beforeEach(() => {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  for (const stmt of ddl) sqlite.exec(stmt)
  db = drizzle(sqlite, {schema})
  holder.db = db
  holder.notified = []
})

/** A Run for one active worker, due now, and its schedule and template. */
function makeRun(targetDay = '2027-08-14') {
  const schedule = db
    .insert(schema.schedules)
    .values({scheduleType: 'fair_booth', scopeKind: 'date_range', scopeLabel: 'Fair 2027'})
    .returning()
    .get()
  const template = db
    .insert(schema.templates)
    .values({name: 'Reminder', content: 'Hi {{firstName}}, you work {{timeSlot}}'})
    .returning()
    .get()
  const person = db
    .insert(schema.people)
    .values({firstName: 'Aaron', lastName: 'Archer', phoneNumber: '+12025550100', status: 'active'})
    .returning()
    .get()
  db.insert(schema.fairBoothSignups)
    .values({scheduleId: schedule.id, personId: person.id, dayDate: targetDay, startMinute: 600, endMinute: 720})
    .run()
  return db
    .insert(schema.fairBoothReminderRuns)
    .values({scheduleId: schedule.id, targetDay, templateId: template.id, scheduledAt: '2000-01-01 00:00:00'})
    .returning()
    .get()
}

const messageCount = () => db.select().from(schema.messages).all().length
const runStatus = (id: number) =>
  db.select().from(schema.fairBoothReminderRuns).where(eq(schema.fairBoothReminderRuns.id, id)).get()?.status

describe('fair booth reminder runs are sent once', () => {
  it('sends a Run, then refuses to send it again from a stale copy', async () => {
    const run = makeRun()
    const sendJob = vi.fn()
    const first = await reminders.fireReminderRun(run, sendJob)
    expect(first?.status).toBe('completed')
    // `run` still says 'scheduled', as a poller's list from before the send would.
    const second = await reminders.fireReminderRun(run, sendJob)
    expect(second).toBeNull()
    expect(messageCount()).toBe(1)
    expect(sendJob).toHaveBeenCalledTimes(1)
    expect(runStatus(run.id)).toBe('completed')
  })

  it('lets exactly one of two simultaneous fires through', async () => {
    const run = makeRun()
    const sendJob = vi.fn()
    const results = await Promise.all([
      reminders.fireReminderRun(run, sendJob),
      reminders.fireReminderRun(run, sendJob),
    ])
    expect(results.filter(Boolean)).toHaveLength(1)
    expect(messageCount()).toBe(1)
    expect(sendJob).toHaveBeenCalledTimes(1)
  })

  it('answers a "send now" that loses the race the way the route always did', async () => {
    const run = makeRun()
    await reminders.fireReminderRun(run, vi.fn())
    await expect(fairBooth.sendReminderRunNow(run.id)).rejects.toThrow('Run already completed')
    expect(messageCount()).toBe(1)
  })
})
