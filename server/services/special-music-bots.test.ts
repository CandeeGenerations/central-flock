import fs from 'node:fs'
import path from 'node:path'
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// Special Music for Bots (plans/central-flock-mcp.md decisions 22 and 23), on a real in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
// Sheet music files live in a temp uploads folder, so History can see they still exist.
const uploads = vi.hoisted(() => {
  const dir = `${process.env.TMPDIR ?? '/tmp'}/cf-sm-bots-${process.pid}`
  process.env.UPLOADS_DIR = dir
  return dir
})
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))
vi.mock('./settings.js', () => ({getSetting: () => '', setSetting: () => {}}))

const {eq} = await import('drizzle-orm')
const {schema} = await import('../db/index.js')
const bots = await import('./special-music-bots.js')
const specials = await import('./specials.js')
const {byBot} = await import('../lib/change-author.js')

let db: MemoryDb
let ddl: string[]
let am: number
let pm: number
let ann: number
let ben: number
let cal: number
let scheduleId: number

const ORIGIN = 'https://flock.test'
const JAN4 = '2099-01-04'
const JAN11 = '2099-01-11'

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  const service = (name: string, time: string) =>
    db.insert(schema.serviceTimes).values({name, dayOfWeek: 0, time}).returning().get().id
  am = service('Sunday 11:00am', '11:00')
  pm = service('Sunday 6:30pm', '18:30')
  const person = (firstName: string, lastName: string, n: number) =>
    db
      .insert(schema.people)
      .values({firstName, lastName, phoneNumber: `+1555555010${n}`})
      .returning()
      .get().id
  ann = person('Ann', 'Lee', 1)
  ben = person('Ben', 'Ray', 2)
  cal = person('Cal', 'Ray', 3)
  scheduleId = db
    .insert(schema.schedules)
    .values({
      scheduleType: 'special_music',
      scopeKind: 'date_range',
      scopeStart: '2099-01-01',
      scopeEnd: '2099-01-31',
      scopeLabel: '1st Quarter - 2099',
      status: 'final',
    })
    .returning()
    .get().id
})

const add = (date: string, serviceTimeId: number, songTitle: string, performerIds: number[], type = 'solo') =>
  specials.createSpecial({date, serviceTimeId, type, songTitle, performerIds})

const history = () => specials.getSpecialMusicHistory().entries.map((e) => e.description)

function withSheet(id: number, name: string) {
  fs.mkdirSync(path.join(uploads, 'special-music'), {recursive: true})
  fs.writeFileSync(path.join(uploads, 'special-music', name), 'pdf')
  const sheetMusicPath = `/uploads/special-music/${name}`
  db.update(schema.specialMusic).set({sheetMusicPath}).where(eq(schema.specialMusic.id, id)).run()
  return sheetMusicPath
}

describe('Special Music for Bots', () => {
  it('lists schedules and every cell, empty ones included', () => {
    add(JAN4, am, 'Amazing Grace', [ann])
    expect(bots.listSchedulesForBot(ORIGIN).schedules).toEqual([
      expect.objectContaining({id: scheduleId, label: '1st Quarter - 2099', final: true}),
    ])
    const read = bots.getScheduleForBot(ORIGIN, '1st quarter')
    expect(read.schedule.link).toBe(`${ORIGIN}/special-music/${scheduleId}`)
    // Four Sundays in Jan 2099 (4, 11, 18, 25) × two services.
    expect(read.cells).toHaveLength(8)
    expect(read.cells[0]).toMatchObject({
      date: JAN4,
      service: 'Sunday 11:00am',
      empty: false,
      song: 'Amazing Grace',
      people: [{personId: ann, name: 'Ann Lee'}],
    })
    expect(read.cells[1]).toMatchObject({date: JAN4, service: 'Sunday 6:30pm', empty: true})
    // No schedule named: the next one.
    expect(bots.getScheduleForBot(ORIGIN).schedule.id).toBe(scheduleId)
  })

  it('switches two cells across AM and PM: content trades, dates stay, one undoable Change by the Bot', () => {
    const a = add(JAN4, am, 'Amazing Grace', [ann])
    const b = add(JAN11, pm, 'It Is Well', [ben, cal], 'duet')
    const result = byBot('Grok', () =>
      bots.switchCells(ORIGIN, {
        schedule: scheduleId,
        first: {date: JAN4, service: 'AM'},
        second: {date: JAN11, service: 'pm'},
      }),
    )
    expect(specials.getSpecial(a.id)).toMatchObject({
      date: JAN4,
      serviceTimeId: am,
      songTitle: 'It Is Well',
      type: 'duet',
      performers: [{personId: ben}, {personId: cal}],
    })
    expect(specials.getSpecial(b.id)).toMatchObject({date: JAN11, serviceTimeId: pm, songTitle: 'Amazing Grace'})
    expect(result.affected.map((p) => p.name).sort()).toEqual(['Ann Lee', 'Ben Ray', 'Cal Ray'])
    expect(result.affected.find((p) => p.personId === ann)).toMatchObject({
      was: ['Jan 4, 2099 (Sunday 11:00am)'],
      now: ['Jan 11, 2099 (Sunday 6:30pm)'],
    })
    // Final stays Final; the note asks Tyler to re-send copies.
    expect(result.note).toMatch(/Final/)
    expect(history()[0]).toBe(
      'Switched Jan 4, 2099 (Sunday 11:00am) and Jan 11, 2099 (Sunday 6:30pm) on “1st Quarter - 2099” (by Grok)',
    )
    specials.undoSpecialMusic()
    expect(specials.getSpecial(a.id)).toMatchObject({songTitle: 'Amazing Grace', performers: [{personId: ann}]})
  })

  it('puts each sheet back on undo after a switch or a new song', () => {
    const a = add(JAN4, am, 'Amazing Grace', [ann])
    const b = add(JAN11, pm, 'It Is Well', [ben])
    const sheetA = withSheet(a.id, 'a.pdf')
    const sheetB = withSheet(b.id, 'b.pdf')
    const cells = {first: {date: JAN4, service: 'AM'}, second: {date: JAN11, service: 'PM'}}
    bots.switchCells(ORIGIN, {schedule: scheduleId, ...cells})
    expect(specials.getSpecial(a.id).sheetMusicPath).toBe(sheetB)
    specials.undoSpecialMusic()
    expect(specials.getSpecial(a.id).sheetMusicPath).toBe(sheetA)
    expect(specials.getSpecial(b.id).sheetMusicPath).toBe(sheetB)
    specials.redoSpecialMusic()
    expect(specials.getSpecial(a.id).sheetMusicPath).toBe(sheetB)
    specials.undoSpecialMusic()

    bots.replaceCell(ORIGIN, {schedule: scheduleId, cell: cells.first, song: 'Victory in Jesus'})
    expect(specials.getSpecial(a.id).sheetMusicPath).toBeNull()
    specials.undoSpecialMusic()
    expect(specials.getSpecial(a.id)).toMatchObject({songTitle: 'Amazing Grace', sheetMusicPath: sheetA})

    // A sheet uploaded after the Change stays: History didn't record it.
    bots.switchCells(ORIGIN, {schedule: scheduleId, ...cells})
    const later = withSheet(a.id, 'later.pdf')
    specials.undoSpecialMusic()
    expect(specials.getSpecial(a.id).sheetMusicPath).toBe(later)
  })

  it('moves a Special into an empty cell', () => {
    const a = add(JAN4, am, 'Amazing Grace', [ann])
    bots.switchCells(ORIGIN, {
      schedule: scheduleId,
      first: {date: JAN4, service: 'Sunday 11:00am'},
      second: {date: JAN11, service: 'Sunday 11:00am'},
    })
    expect(specials.getSpecial(a.id)).toMatchObject({date: JAN11, serviceTimeId: am, status: 'will_perform'})
  })

  it('replaces people by name, re-guessing the kind, and keeps what is left out', () => {
    const a = add(JAN4, am, 'Amazing Grace', [ann])
    const result = bots.replaceCell(ORIGIN, {
      schedule: scheduleId,
      cell: {date: JAN4, service: 'AM'},
      people: ['ben ray', cal],
    })
    expect(specials.getSpecial(a.id)).toMatchObject({
      type: 'duet',
      songTitle: 'Amazing Grace',
      performers: [{personId: ben}, {personId: cal}],
    })
    expect(result.affected.map((p) => p.name).sort()).toEqual(['Ann Lee', 'Ben Ray', 'Cal Ray'])
    expect(history()[0]).toBe('Replaced Jan 4, 2099 (Sunday 11:00am) on “1st Quarter - 2099”')
  })

  it('refuses an ambiguous name with the choices', () => {
    add(JAN4, am, 'Amazing Grace', [ann])
    expect(() =>
      bots.replaceCell(ORIGIN, {schedule: scheduleId, cell: {date: JAN4, service: 'AM'}, people: ['Ray']}),
    ).toThrow(/Ben Ray \(id \d+\), Cal Ray \(id \d+\)/)
  })

  it('fills an empty cell with a new Special', () => {
    const result = bots.replaceCell(ORIGIN, {
      schedule: scheduleId,
      cell: {date: JAN11, service: 'PM'},
      people: [ann],
      song: 'How Great Thou Art',
    })
    expect(result.changes[0].after).toMatchObject({empty: false, kind: 'solo', song: 'How Great Thou Art'})
    expect(history()[0]).toMatch(/^Filled Jan 11, 2099/)
  })

  it('warns about a Double Booking but still makes the change', () => {
    add(JAN4, am, 'Amazing Grace', [ann])
    const nursery = db
      .insert(schema.schedules)
      .values({scheduleType: 'nursery', scopeKind: 'monthly', month: 1, year: 2099, scopeLabel: 'Jan'})
      .returning()
      .get().id
    const worker = db.insert(schema.nurseryWorkers).values({personId: ben}).returning().get().id
    db.insert(schema.nurseryAssignments)
      .values({scheduleId: nursery, date: JAN4, serviceTimeId: am, slot: 1, workerId: worker})
      .run()
    const result = bots.replaceCell(ORIGIN, {schedule: scheduleId, cell: {date: JAN4, service: 'AM'}, people: [ben]})
    expect(result.warnings).toEqual([expect.stringMatching(/Ben Ray is in the nursery on 2099-01-04/)])
    expect(result.changes[0].after.people).toEqual([{personId: ben, name: 'Ben Ray'}])
  })

  it('refuses cells outside the schedule or already past', () => {
    expect(() =>
      bots.replaceCell(ORIGIN, {schedule: scheduleId, cell: {date: '2099-02-01', service: 'AM'}, people: [ann]}),
    ).toThrow(/outside/)
    db.update(schema.schedules).set({scopeStart: '2000-01-01'}).run()
    expect(() =>
      bots.replaceCell(ORIGIN, {schedule: scheduleId, cell: {date: '2000-01-02', service: 'AM'}, people: [ann]}),
    ).toThrow(/has passed/)
  })
})
