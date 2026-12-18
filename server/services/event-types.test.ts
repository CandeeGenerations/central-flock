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

const eventTypes = await import('./event-types.js')

beforeEach(() => {
  const conn = new Database(':memory:')
  conn.pragma('foreign_keys = ON')
  const db = drizzle(conn, {schema})
  migrate(db, {migrationsFolder: MIGRATIONS})
  holder.db = db
})

describe('keywordMatcher', () => {
  const match = eventTypes.keywordMatcher([
    {id: 1, keywords: ['out', 'away']},
    {id: 2, keywords: ['youth']},
    {id: 3, keywords: ['out']},
  ])

  it('matches a keyword as a whole word, any case', () => {
    expect(match('Angie - OUT')).toBe(1)
    expect(match('Frank out')).toBe(1)
    expect(match('Pastor away (conference)')).toBe(1)
  })

  it('does not match inside a longer word', () => {
    expect(match('Outreach night')).toBeNull()
    expect(match('Youthful worship')).toBeNull()
  })

  it('uses the first type in order', () => {
    expect(match('Youth out')).toBe(1)
    expect(match('Youth Lock-in')).toBe(2)
  })
})

describe('starting types (migration 0075)', () => {
  it('sorts production titles into the expected types', () => {
    const types = eventTypes.listEventTypes()
    const name = new Map(types.map((t) => [t.id, t.name]))
    const match = eventTypes.keywordMatcher(types)
    const typeOf = (title: string) => {
      const id = match(title)
      return id === null ? null : name.get(id)
    }
    const expected: Record<string, string> = {
      'Sunday Morning Church': 'Services',
      'Wednesday Evening Church': 'Services',
      'Christmas Candlelight Service': 'Services',
      "The Lord's Supper": 'Services',
      'Juni - OUT': 'Out',
      'Frank - OUT': 'Out',
      'Youth Saturation': 'Youth',
      'Forge I': 'Youth',
      'Church Picnic Kids & Youth Extravaganza': 'Youth',
      'Youth Workers Meeting': 'Youth',
      "Men's Breakfast & Work Day": 'Men',
      "Faithful Men's Meeting": 'Men',
      'Men & Boys BEAST FEAST': 'Men',
      'Loyal Ladies Jingle Mingle': 'Ladies',
      'Ladies & Girls Spring Tea': 'Ladies',
      'Church Family Thanksgiving Dinner': 'Church events',
      '64th Church Anniversary': 'Church events',
      'PWC Fair': 'Church events',
      'Cookies & Carols Christmas Concert at Fellowship House': 'Church events',
      'Fellowship House': 'Fellowship House',
      'Fellowship House Bible Study': 'Fellowship House',
      'Cleaning & Visitation': 'Visitation',
      Filming: 'Filming',
      'Annual Report Meeting': 'Meetings',
      'AGM National Conference': 'Meetings',
      'Bible Institute Study Group': 'Meetings',
      'Christmas Day': 'Holidays & Sundays',
      'Resurrection Sunday': 'Holidays & Sundays',
      'National Day of Prayer': 'Holidays & Sundays',
      'Daylight Saving & Veterans Sunday': 'Holidays & Sundays',
      Holiday: 'Holidays & Sundays',
    }
    for (const [title, type] of Object.entries(expected)) expect([title, typeOf(title)]).toEqual([title, type])
  })
})

describe('eventTypeResolver', () => {
  // These build their own types; the migration's starting set would match first.
  beforeEach(() => {
    ;(holder.db as ReturnType<typeof drizzle<typeof schema>>).delete(schema.eventTypes).run()
  })

  it('lets a hand pick win over keywords, and "auto" undo it', () => {
    const out = eventTypes.createEventType({name: 'Out', color: '#EF4444', keywords: ['out']})
    const youth = eventTypes.createEventType({name: 'Youth', color: '#F97316', keywords: []})
    const event = {eventUid: 'uid-1', title: 'Angie - OUT'}

    expect(eventTypes.eventTypeResolver()(event)).toEqual({typeId: out.id, typeSource: 'keyword'})

    eventTypes.setEventTypePick('uid-1', youth.id)
    expect(eventTypes.eventTypeResolver()(event)).toEqual({typeId: youth.id, typeSource: 'picked'})

    eventTypes.setEventTypePick('uid-1', null)
    expect(eventTypes.eventTypeResolver()(event)).toEqual({typeId: null, typeSource: 'picked'})

    eventTypes.setEventTypePick('uid-1', 'auto')
    expect(eventTypes.eventTypeResolver()(event)).toEqual({typeId: out.id, typeSource: 'keyword'})
  })

  it('drops picks of a deleted type', () => {
    const youth = eventTypes.createEventType({name: 'Youth', color: '#F97316', keywords: []})
    eventTypes.setEventTypePick('uid-2', youth.id)
    eventTypes.deleteEventType(youth.id)
    expect(eventTypes.eventTypeResolver()({eventUid: 'uid-2', title: 'Lock-in'})).toEqual({
      typeId: null,
      typeSource: null,
    })
  })

  it('rejects a bad colour and an empty name', () => {
    expect(() => eventTypes.createEventType({name: '', color: '#EF4444'})).toThrow('Name is required')
    expect(() => eventTypes.createEventType({name: 'Out', color: 'red'})).toThrow('Colour')
  })
})
