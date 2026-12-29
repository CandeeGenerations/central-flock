import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// A Bot reviews draft devotion schedules (scan drafts), on a real in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const bots = await import('./scan-draft-bots.js')
const {schema} = await import('../db/index.js')

let db: MemoryDb
let ddl: string[]
const ORIGIN = 'https://flock.test'

beforeAll(async () => {
  ddl = await schemaDdl()
})

const row = (number: number, date: string, over: Record<string, unknown> = {}) => ({
  date,
  dayOfWeek: null,
  number,
  devotionType: 'original',
  subcode: null,
  guestSpeaker: null,
  guestNumber: null,
  referencedDevotions: [],
  bibleReference: null,
  songName: null,
  ...over,
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  db.insert(schema.devotions).values({number: 100, date: '2027-01-01', devotionType: 'original'}).run()
  db.insert(schema.scanDrafts)
    .values({
      month: 'January',
      year: 2027,
      createdAt: '2026-12-01 10:00:00',
      data: JSON.stringify({
        devotions: [
          row(102, '2027-01-03', {
            devotionType: 'guest',
            guestSpeaker: 'Tyler',
            subcode: '24',
            generatedTitle: 'The Good Shepherd',
            generatedBibleReference: 'John 10:11',
            generatedTalkingPoints: '- One\n- Two\n- Three',
            generatedPassageId: 7,
          }),
          row(100, '2027-01-01', {songName: 'Seed Song'}),
          row(101, '2027-01-02', {devotionType: 'revisit', referencedDevotions: [50], bibleReference: 'Psalm 23'}),
        ],
      }),
    })
    .run()
  db.insert(schema.scanDrafts)
    .values({month: 'February', year: 2027, createdAt: '2026-12-02 10:00:00', data: '{"devotions":[]}'})
    .run()
})

describe('listScheduleDraftsForBot', () => {
  it('lists drafts newest first, with their size and number range', () => {
    const {drafts} = bots.listScheduleDraftsForBot(ORIGIN)
    expect(drafts.map((d) => d.month)).toEqual(['February', 'January'])
    expect(drafts[1]).toMatchObject({devotions: 3, firstNumber: 100, lastNumber: 102})
    expect(drafts[1].link).toBe(`${ORIGIN}/devotions/scan?draft=${drafts[1].id}`)
  })
})

describe('getScheduleDraftForBot', () => {
  it('reads a draft in devotion order, with its Passage, subcode and what is already imported', () => {
    const id = bots.listScheduleDraftsForBot(ORIGIN).drafts[1].id
    const draft = bots.getScheduleDraftForBot(ORIGIN, id)!
    expect(draft.devotions.map((d) => d.number)).toEqual([100, 101, 102])
    expect(draft.devotions[0]).toMatchObject({songName: 'Seed Song', alreadyImported: true})
    expect(draft.devotions[1]).toMatchObject({type: 'revisit', revisitOf: [50], alreadyImported: false})
    expect(draft.devotions[2]).toMatchObject({
      speaker: 'Tyler',
      subcode: '24',
      reference: 'John 10:11',
      passage: {id: 7, title: 'The Good Shepherd'},
    })
  })

  it('reports the Scan page issues', () => {
    db.insert(schema.scanDrafts)
      .values({
        month: 'March',
        year: 2027,
        createdAt: '2026-12-03 10:00:00',
        data: JSON.stringify({devotions: [row(200, '2027-03-01'), row(205, '2027-03-02')]}),
      })
      .run()
    const draft = bots.getScheduleDraftForBot(ORIGIN)!
    expect(draft.month).toBe('March')
    expect(draft.issues.length).toBeGreaterThan(0)
  })

  it('answers null for a missing draft', () => {
    expect(bots.getScheduleDraftForBot(ORIGIN, 999)).toBeNull()
  })
})
