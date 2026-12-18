import Database from 'better-sqlite3'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {migrate} from 'drizzle-orm/better-sqlite3/migrator'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'

const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../db/migrations')
const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const feed = await import('./calendar-print-feed.js')

beforeEach(() => {
  const conn = new Database(':memory:')
  conn.pragma('foreign_keys = ON')
  const db = drizzle(conn, {schema})
  migrate(db, {migrationsFolder: MIGRATIONS})
  holder.db = db
})

function addPrint(date: string, title: string) {
  const db = holder.db as ReturnType<typeof drizzle<typeof schema>>
  const [year, month] = date.split('-').map(Number)
  const page =
    db
      .select()
      .from(schema.calendarPrintPages)
      .all()
      .find((p) => p.year === year && p.month === month) ??
    db.insert(schema.calendarPrintPages).values({year, month}).returning().get()
  db.insert(schema.calendarPrintEvents).values({pageId: page.id, date, title, style: 'regular'}).run()
}

describe('printFeedEvents', () => {
  const from = '2027-01-10T05:00:00.000Z' // Jan 10, midnight Eastern
  const to = '2027-01-20T05:00:00.000Z'

  it('reads the time from the title, in Eastern time, and leaves Unconfirmed Events out', () => {
    addPrint('2027-01-14', 'Fellowship House Bible Study\n\n10:30 am')
    addPrint('2027-01-16', 'Forge I\n2 pm')
    addPrint('2027-01-18', 'Holiday')
    addPrint('2027-01-19', '* Maybe Event')
    const events = feed.printFeedEvents(from, to, [])
    expect(events.map((e) => [e.title, e.startDate, e.allDay])).toEqual([
      ['Fellowship House Bible Study', '2027-01-14T15:30:00.000Z', false],
      ['Forge I', '2027-01-16T19:00:00.000Z', false],
      ['Holiday', '2027-01-18T05:00:00.000Z', true],
    ])
    expect(events[2].endDate).toBe('2027-01-19T05:00:00.000Z')
    expect(events.every((e) => e.calendarName === 'Calendar Print')).toBe(true)
  })

  it('leaves out a print Event that a synced event on the same day already covers', () => {
    addPrint('2027-01-14', 'Fellowship House Bible Study\n\n10:30 am')
    addPrint('2027-01-15', 'Fellowship House Bible Study\n\n10:30 am')
    const synced = [{title: 'Fellowship House', startDate: '2027-01-14T15:30:00.000Z'}]
    expect(feed.printFeedEvents(from, to, synced).map((e) => e.startDate)).toEqual(['2027-01-15T15:30:00.000Z'])
  })

  it('starts all-day events at Eastern midnight on DST-change days', () => {
    addPrint('2027-03-14', 'Daylight Saving Time Begins')
    addPrint('2027-11-06', 'Fall Festival')
    const events = feed.printFeedEvents('2027-03-01T00:00:00Z', '2027-12-01T00:00:00Z', [])
    const spring = events.find((e) => e.title.startsWith('Daylight'))!
    expect(spring.startDate).toBe('2027-03-14T05:00:00.000Z') // midnight EST
    expect(spring.endDate).toBe('2027-03-15T04:00:00.000Z') // midnight EDT
    const fall = events.find((e) => e.title === 'Fall Festival')!
    expect(fall.startDate).toBe('2027-11-06T04:00:00.000Z') // midnight EDT
    expect(fall.endDate).toBe('2027-11-07T04:00:00.000Z') // midnight EDT, before the 2 am switch
  })
})
