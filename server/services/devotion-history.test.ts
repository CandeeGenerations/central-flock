import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// Devotion History (plans/central-flock-mcp.md decision 37), on a real in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const history = await import('./devotion-history.js')
const records = await import('./devotion-records.js')
const bots = await import('./devotion-bots.js')
const {byBot} = await import('../lib/change-author.js')
const {schema} = await import('../db/index.js')

let db: MemoryDb
let ddl: string[]
const ORIGIN = 'https://flock.test'

beforeAll(async () => {
  ddl = await schemaDdl()
})

const byNumber = (n: number) =>
  db
    .select()
    .from(schema.devotions)
    .all()
    .find((d) => d.number === n)
const descriptions = () => history.listDevotionHistory().entries.map((e) => e.description)

let first: number
let second: number

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  first = db
    .insert(schema.devotions)
    .values({number: 100, date: '2027-01-01', devotionType: 'guest', guestSpeaker: 'Tyler', title: 'One'})
    .returning()
    .get().id
  second = db
    .insert(schema.devotions)
    .values({number: 101, date: '2027-01-02', devotionType: 'original', title: 'Two', subcode: 'G'})
    .returning()
    .get().id
})

describe('recording', () => {
  it('records an edit with the fields it changed, and nothing for a save that changed nothing', () => {
    records.updateDevotion(first, {title: 'One, again', subcode: '24'})
    records.updateDevotion(first, {title: 'One, again'})
    expect(descriptions()).toEqual(['Edited #100: subcode, title'])
  })

  it('records adds, deletes, toggles and swaps', () => {
    const added = records.createDevotion({number: 102, date: '2027-01-03', devotionType: 'favorite'})
    records.toggleDevotionField(added.id, 'produced')
    records.swapDevotions(first, second)
    records.deleteDevotion(added.id)
    expect(descriptions()).toEqual(['Deleted #102', 'Swapped #100 and #101', 'Edited #102: produced', 'Added #102'])
  })
})

describe('undo, redo and restore', () => {
  it('undoes and redoes an edit', () => {
    records.updateDevotion(first, {title: 'Changed'})
    history.undoDevotionChange()
    expect(byNumber(100)!.title).toBe('One')
    expect(history.listDevotionHistory()).toMatchObject({canUndo: false, canRedo: true})
    history.redoDevotionChange()
    expect(byNumber(100)!.title).toBe('Changed')
  })

  it('brings a deleted devotion back with its id, and undoes a swap', () => {
    records.swapDevotions(first, second)
    expect(byNumber(100)!.title).toBe('Two')
    records.deleteDevotion(second)
    history.undoDevotionChange()
    expect(byNumber(101)!.id).toBe(second)
    history.undoDevotionChange()
    expect(byNumber(100)!.title).toBe('One')
    expect(byNumber(101)!.subcode).toBe('G')
  })

  it('undoes a renumber that frees and takes a number', () => {
    records.updateDevotion(second, {number: 103})
    records.updateDevotion(first, {number: 101})
    history.undoDevotionChange()
    history.undoDevotionChange()
    expect([byNumber(100)!.id, byNumber(101)!.id]).toEqual([first, second])
  })

  it('restores to an earlier Change, as one Change that can be undone', () => {
    records.updateDevotion(first, {title: 'A'})
    const target = history.listDevotionHistory().entries[0].id
    records.updateDevotion(first, {title: 'B'})
    records.updateDevotion(second, {title: 'C'})
    history.restoreDevotionsTo(target)
    expect([byNumber(100)!.title, byNumber(101)!.title]).toEqual(['A', 'Two'])
    history.undoDevotionChange()
    expect([byNumber(100)!.title, byNumber(101)!.title]).toEqual(['B', 'C'])
  })

  it('says when there is nothing to undo', () => {
    expect(() => history.undoDevotionChange()).toThrow('Nothing to undo')
  })
})

describe('editDevotionsForBot', () => {
  it('edits only the fields sent, one Change each, worded with the Bot', () => {
    const {results} = byBot('Grok', () =>
      bots.editDevotionsForBot(ORIGIN, [
        {number: 100, subcode: ' 24 ', reference: 'Jn 10:11', talkingPoints: ['- One', 'Two']},
        {number: 101, notes: 'Re-air of #50'},
        {number: 999, title: 'Nope'},
        {number: 100, reference: 'Hezekiah 1:1'},
      ]),
    )
    expect(results.map((r) => r.ok)).toEqual([true, true, false, false])
    expect(results[0]).toMatchObject({changed: ['subcode', 'Scripture', 'talking points']})
    expect(byNumber(100)).toMatchObject({subcode: '24', bibleReference: 'John 10:11', talkingPoints: '- One\n- Two'})
    expect(byNumber(100)!.title).toBe('One')
    expect(descriptions()).toEqual([
      'Edited #101: notes (by Grok)',
      'Edited #100: subcode, Scripture, talking points (by Grok)',
    ])
    history.undoDevotionChange()
    expect(byNumber(101)!.notes).toBeNull()
  })

  it('clears a field sent as null', () => {
    bots.editDevotionsForBot(ORIGIN, [{number: 101, subcode: null}])
    expect(byNumber(101)!.subcode).toBeNull()
  })

  it('reads devotions by number and by date', () => {
    const read = bots.getDevotionsForBot(ORIGIN, {numbers: [101, 555]})
    expect(read.devotions.map((d) => d.number)).toEqual([101])
    expect(read).toMatchObject({notFound: [555]})
    expect(bots.getDevotionsForBot(ORIGIN, {from: '2027-01-01', to: '2027-01-01'}).devotions[0].title).toBe('One')
  })
})
