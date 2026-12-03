import Database from 'better-sqlite3'
import {eq} from 'drizzle-orm'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {migrate} from 'drizzle-orm/better-sqlite3/migrator'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'

// Writes that must answer 404 when nothing matched, and report what they actually did, against an
// in-memory database built from the migrations.
const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../db/migrations')
const holder = vi.hoisted(() => ({db: null as unknown, sqlite: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  get sqlite() {
    return holder.sqlite
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const sermons = await import('./sermons.js')
const rsvp = await import('./rsvp.js')

type Db = ReturnType<typeof drizzle<typeof schema>>
let db: Db

beforeEach(() => {
  const conn = new Database(':memory:')
  conn.pragma('foreign_keys = ON')
  db = drizzle(conn, {schema})
  migrate(db, {migrationsFolder: MIGRATIONS})
  holder.db = db
  holder.sqlite = conn
})

function person(n: number) {
  return db
    .insert(schema.people)
    .values({firstName: `P${n}`, lastName: 'Example', phoneNumber: `+1202555010${n}`})
    .returning()
    .get()
}

/** Two sermons, each with one Social Quote and one reflection. */
function twoSermons() {
  const svc = db.insert(schema.serviceTimes).values({name: 'Sunday AM', dayOfWeek: 0, time: '10:00'}).returning().get()
  const speaker = person(0)
  return ['2026-11-22', '2026-11-29'].map((sermonDate) => {
    const sermon = db
      .insert(schema.sermons)
      .values({serviceTimeId: svc.id, sermonDate, speakerPersonId: speaker.id, transcript: 'Text.'})
      .returning()
      .get()
    const quote = db
      .insert(schema.sermonSocialQuotes)
      .values({
        sermonId: sermon.id,
        verbatimText: 'v',
        cleanedText: 'c',
        polishedText: 'p',
        rankTier: 'high',
        rankOrder: 1,
      })
      .returning()
      .get()
    const reflection = db
      .insert(schema.sermonReflections)
      .values({sermonId: sermon.id, body: 'b', rankTier: 'high', rankOrder: 1})
      .returning()
      .get()
    return {sermon, quote, reflection}
  })
}

describe('sermon writes', () => {
  it('edits a Social Quote or reflection only through its own sermon', () => {
    const [a, b] = twoSermons()
    expect(() => sermons.updateSermonQuote(a.sermon.id, b.quote.id, {used: true})).toThrow('Not found')
    expect(() => sermons.updateSermonReflection(a.sermon.id, b.reflection.id, {used: true})).toThrow('Not found')
    const quote = db.select().from(schema.sermonSocialQuotes).where(eq(schema.sermonSocialQuotes.id, b.quote.id)).get()
    expect(quote?.used).toBe(false)

    expect(sermons.updateSermonQuote(b.sermon.id, b.quote.id, {used: true})).toEqual({success: true})
    expect(sermons.updateSermonReflection(b.sermon.id, b.reflection.id, {favorite: true})).toEqual({success: true})
  })

  it('answers 404 for a Social Quote that does not exist', () => {
    const [a] = twoSermons()
    expect(() => sermons.updateSermonQuote(a.sermon.id, 9999, {used: true})).toThrow('Not found')
  })

  it('answers 404 when editing or deleting a sermon that does not exist', () => {
    twoSermons()
    expect(() => sermons.updateSermon(9999, {title: 'New'})).toThrow('Not found')
    expect(() => sermons.deleteSermon(9999)).toThrow('Not found')
  })
})

describe('rsvp bulk removal', () => {
  it('reports how many entries it actually removed', () => {
    const list = db.insert(schema.rsvpLists).values({name: 'Picnic'}).returning().get()
    const ids = [1, 2].map(
      (n) =>
        db
          .insert(schema.rsvpEntries)
          .values({rsvpListId: list.id, personId: person(n).id})
          .returning()
          .get().id,
    )
    expect(rsvp.bulkUpdateRsvpEntries({ids: [...ids, 9999], removeFromList: true})).toEqual({removed: 2})
  })
})
