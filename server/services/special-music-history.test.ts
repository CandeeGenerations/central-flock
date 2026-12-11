import {eq, sql} from 'drizzle-orm'
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// Special Music History (plans/central-flock-mcp.md decision 31, docs/adr/0047), on a real in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))
vi.mock('./settings.js', () => ({getSetting: () => '', setSetting: () => {}}))

const {schema} = await import('../db/index.js')
const specials = await import('./specials.js')
const {byBot} = await import('../lib/change-author.js')
const {rollWillPerformToReview} = await import('./specials-scheduler.js')
const schedules = await import('./schedules.js')

let db: MemoryDb
let ddl: string[]
let am: number
let ann: number
let ben: number

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  am = db.insert(schema.serviceTimes).values({name: 'Sunday AM', dayOfWeek: 0, time: '11:00'}).returning().get().id
  ann = db.insert(schema.people).values({firstName: 'Ann', phoneNumber: '+15555550101'}).returning().get().id
  ben = db.insert(schema.people).values({firstName: 'Ben', phoneNumber: '+15555550102'}).returning().get().id
})

const history = () => specials.getSpecialMusicHistory().entries.map((e) => e.description)
const one = (id: number) => specials.getSpecial(id)
const FUTURE = '2099-01-04'

function add(songTitle = 'Amazing Grace', performerIds = [ann]) {
  return specials.createSpecial({date: FUTURE, serviceTimeId: am, type: 'solo', songTitle, performerIds})
}

describe('Special Music History', () => {
  it('records adds, edits and deletes in plain words, and undoes and redoes them', () => {
    const s = add()
    specials.updateSpecial(s.id, {songTitle: 'It Is Well', performerIds: [ben]})
    expect(history()).toEqual([
      'Edited “Amazing Grace” on Jan 4, 2099 (Sunday AM)',
      'Added “Amazing Grace” on Jan 4, 2099 (Sunday AM)',
    ])

    expect(specials.undoSpecialMusic().description).toMatch(/^Edited/)
    expect(one(s.id)).toMatchObject({songTitle: 'Amazing Grace', performers: [{personId: ann}]})
    specials.redoSpecialMusic()
    expect(one(s.id)).toMatchObject({songTitle: 'It Is Well', performers: [{personId: ben}]})

    specials.deleteSpecial(s.id)
    specials.undoSpecialMusic()
    // Back under its own id, performers and all.
    expect(one(s.id)).toMatchObject({songTitle: 'It Is Well', performers: [{personId: ben}]})
  })

  it('records nothing for a save that changed nothing', () => {
    const s = add()
    specials.updateSpecial(s.id, {songTitle: 'Amazing Grace'})
    expect(history()).toHaveLength(1)
  })

  it('restores to an earlier Change as one new, undoable Change', () => {
    const s = add()
    const first = specials.getSpecialMusicHistory().entries[0].id
    specials.updateSpecial(s.id, {songTitle: 'Second'})
    const other = add('Another')
    specials.updateSpecial(s.id, {songTitle: 'Third'})

    specials.restoreSpecialMusic(first)
    expect(one(s.id).songTitle).toBe('Amazing Grace')
    expect(() => one(other.id)).toThrow()
    expect(history()[0]).toMatch(/^Restored to “Added “Amazing Grace”/)

    specials.undoSpecialMusic()
    expect(one(s.id).songTitle).toBe('Third')
    expect(one(other.id).songTitle).toBe('Another')
  })

  it('a new Change ends the redo trail', () => {
    const s = add()
    specials.updateSpecial(s.id, {songTitle: 'Second'})
    specials.undoSpecialMusic()
    specials.updateSpecial(s.id, {songTitle: 'Other'})
    expect(() => specials.redoSpecialMusic()).toThrow('Nothing to redo')
  })

  it('never records the nightly roll-over, and re-derives status after an undo', () => {
    const s = add()
    // The Special's date passes: it rolls over without a Change.
    db.update(schema.specialMusic).set({date: '2020-01-05'}).run()
    rollWillPerformToReview()
    expect(one(s.id).status).toBe('needs_review')
    specials.markSpecialReviewed(s.id)
    expect(history()[0]).toBe('Marked “Amazing Grace” on Jan 5, 2020 (Sunday AM) performed')

    specials.undoSpecialMusic()
    expect(one(s.id).status).toBe('needs_review')
  })

  it('keeps a Special dated today will-perform after an undo, as the roll-over does', () => {
    const s = add()
    const today = db.get<{d: string}>(sql`SELECT date('now', 'localtime') AS d`).d
    db.update(schema.specialMusic).set({date: today}).run()
    specials.updateSpecial(s.id, {songTitle: 'Changed'})
    specials.undoSpecialMusic()
    expect(one(s.id).status).toBe('will_perform')
  })

  it('skips a performer deleted since, rather than failing', () => {
    const s = add('Duet', [ann, ben])
    specials.updateSpecial(s.id, {performerIds: [ann]})
    db.delete(schema.people).where(eq(schema.people.id, ben)).run()
    specials.undoSpecialMusic()
    expect(one(s.id).performers.map((p) => p.personId)).toEqual([ann])
  })

  it('brings a Special back as a one-off when its service time was deleted since', () => {
    const s = add()
    specials.deleteSpecial(s.id)
    db.delete(schema.serviceTimes).where(eq(schema.serviceTimes.id, am)).run()
    specials.undoSpecialMusic()
    expect(one(s.id)).toMatchObject({serviceTimeId: null, serviceLabel: 'Removed service', songTitle: 'Amazing Grace'})
  })

  it('words a Bot’s Changes with its name', () => {
    const s = add()
    byBot('Grok', () => specials.updateSpecial(s.id, {songTitle: 'Switched'}))
    expect(history()[0]).toBe('Edited “Amazing Grace” on Jan 4, 2099 (Sunday AM) (by Grok)')
  })

  it('records clearing a schedule as one Change that brings every Special back', () => {
    const a = add('One')
    const b = specials.createSpecial({date: '2099-01-11', serviceTimeId: am, type: 'duet', performerIds: [ann, ben]})
    const schedule = db
      .insert(schema.schedules)
      .values({
        scheduleType: 'special_music',
        scopeKind: 'date_range',
        scopeStart: '2099-01-01',
        scopeEnd: '2099-03-31',
        scopeLabel: '1st Quarter - 2099',
      })
      .returning()
      .get()
    expect(schedules.clearSpecialMusicCells(schedule.id)).toEqual({deleted: 2})
    expect(history()[0]).toBe('Cleared 2 Specials from “1st Quarter - 2099”')

    specials.undoSpecialMusic()
    expect(one(a.id).songTitle).toBe('One')
    expect(one(b.id).performers.map((p) => p.personId)).toEqual([ann, ben])
  })
})
