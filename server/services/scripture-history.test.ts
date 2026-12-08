import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// The devotion bot's Scripture history and reference check (plans/central-flock-mcp.md), on a real
// in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const {checkScriptureReferences, scriptureHistory} = await import('./scripture-history.js')
const {schema} = await import('../db/index.js')

let db: MemoryDb
let ddl: string[]

beforeAll(async () => {
  ddl = await schemaDdl()
})

type DevotionRow = typeof schema.devotions.$inferInsert

function devotion(number: number, over: Partial<DevotionRow>) {
  db.insert(schema.devotions)
    .values({number, date: `2026-01-${String(number).padStart(2, '0')}`, devotionType: 'guest', ...over})
    .run()
}

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  devotion(1, {
    guestSpeaker: 'Tyler',
    bibleReference: 'John 10:11, 30',
    title: 'The Good Shepherd',
    talkingPoints: 'He knows us',
  })
  devotion(2, {devotionType: 'original', bibleReference: 'Psalm 23', title: 'The Lord Is My Shepherd'})
  devotion(3, {devotionType: 'revisit', bibleReference: 'John 10:11', title: 'The Good Shepherd (again)'})
  devotion(4, {guestSpeaker: 'Gabe', bibleReference: 'John 10:1-5', title: 'The Door', talkingPoints: 'The door'})
  devotion(5, {guestSpeaker: 'Tyler', bibleReference: 'Not a verse 99:99', title: 'Broken'})
  devotion(6, {guestSpeaker: 'Tyler', bibleReference: null, title: 'No scripture yet'})
  db.insert(schema.generatedPassages)
    .values({title: 'Rest', bibleReference: 'Matthew 11:28-30', talkingPoints: 'Come\nTake\nLearn', recorded: true})
    .run()
})

describe('scriptureHistory', () => {
  it('lists every non-revisit devotion with a reference, oldest first, then the pool', () => {
    const history = scriptureHistory()
    expect(history.uses.map((u) => (u.source === 'devotion' ? u.number : `pool ${u.passageId}`))).toEqual([
      1,
      2,
      4,
      5,
      'pool 1',
    ])
    expect(history.uses[4]).toMatchObject({source: 'pool', state: 'available', recorded: true})
    expect(JSON.stringify(history)).not.toContain('He knows us')
  })

  it('filters devotions by speaker, type and date, and can leave the pool out', () => {
    const numbers = (h: ReturnType<typeof scriptureHistory>) =>
      h.uses.flatMap((u) => (u.source === 'devotion' ? [u.number] : []))
    expect(numbers(scriptureHistory({speaker: 'tyler'}))).toEqual([1, 5])
    expect(numbers(scriptureHistory({type: 'original'}))).toEqual([2])
    expect(numbers(scriptureHistory({from: '2026-01-02', to: '2026-01-04'}))).toEqual([2, 4])
    expect(scriptureHistory({includePool: false}).uses.every((u) => u.source === 'devotion')).toBe(true)
  })
})

describe('checkScriptureReferences', () => {
  it('returns overlaps with their talking points, and same-chapter uses apart', () => {
    const {checks, unreadableHistory} = checkScriptureReferences(['Jn 10:30'])
    expect(unreadableHistory).toBe(1)
    const check = checks[0]
    expect(check).toMatchObject({ok: true, canonical: 'John 10:30'})
    if (!check.ok) throw new Error('expected ok')
    expect(check.overlaps).toEqual([
      expect.objectContaining({number: 1, sharedVerses: 'John 10:30', talkingPoints: 'He knows us'}),
    ])
    expect(check.sameChapter).toEqual([expect.objectContaining({number: 4, chapter: 'John 10'})])
  })

  it('leaves revisits out, counts a whole chapter, and checks the pool', () => {
    const [shepherd, still, rest] = checkScriptureReferences(['John 10:11', 'Psalm 23:2', 'Matthew 11:29']).checks
    expect(shepherd.ok && shepherd.overlaps.map((o) => o.source === 'devotion' && o.number)).toEqual([1])
    expect(still.ok && still.overlaps.map((o) => o.source === 'devotion' && o.number)).toEqual([2])
    expect(rest.ok && rest.overlaps).toEqual([
      expect.objectContaining({source: 'pool', title: 'Rest', talkingPoints: 'Come\nTake\nLearn'}),
    ])
  })

  it('says why a reference is not in the AKJV', () => {
    expect(checkScriptureReferences(['John 3:40']).checks[0]).toEqual({
      reference: 'John 3:40',
      ok: false,
      problem: 'John 3 has 36 verses',
    })
  })
})
