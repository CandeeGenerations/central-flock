import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {HttpError} from '../lib/http-error.js'
import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// The Workers' Notes services the server functions call, on a real in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const notes = await import('./workers-notes.js')

let db: MemoryDb
let ddl: string[]

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
})

function failure(fn: () => unknown) {
  try {
    fn()
  } catch (error) {
    if (error instanceof HttpError) return {status: error.status, message: error.message, extra: error.extra}
    throw error
  }
  throw new Error('expected an HttpError')
}

describe('editions', () => {
  it('starts the first edition at lesson 1 when no starting number is given', () => {
    expect(notes.createWorkersNotesEdition({year: 2027, term: 1}).startingLessonNumber).toBe(1)
    // An earlier term created later still has nothing before it, so it starts at 1 too.
    expect(notes.createWorkersNotesEdition({year: 2026, term: 3}).startingLessonNumber).toBe(1)
  })

  it('takes a starting lesson number for the first edition, then continues the sequence', () => {
    const first = notes.createWorkersNotesEdition({year: 2027, term: 1, startingLessonNumber: 10})
    expect(first).toMatchObject({year: 2027, term: 1, startingLessonNumber: 10, status: 'draft'})

    const edition = notes.getWorkersNotesEdition(first.id)
    expect(edition.months.map((m) => m.month)).toEqual([1, 2, 3, 4])
    expect(edition.blocks.map((b) => b.kind)).toEqual(['note', 'next_term_forms', 'growth_plan', 'month_themes'])
    expect(edition.lessonRows.length).toBeGreaterThan(0)

    const second = notes.createWorkersNotesEdition({year: 2027, term: 2})
    expect(second.startingLessonNumber).toBe(10 + edition.lessonRows.length)
    expect(notes.listWorkersNotesEditions().map((e) => e.term)).toEqual([2, 1])
  })

  it('refuses a second edition for the same term with its id', () => {
    const {id} = notes.createWorkersNotesEdition({year: 2027, term: 1, startingLessonNumber: 1})
    expect(failure(() => notes.createWorkersNotesEdition({year: 2027, term: 1, startingLessonNumber: 1}))).toEqual({
      status: 409,
      message: 'An edition already exists for that year and term',
      extra: {editionId: id},
    })
  })

  it('checks block and lesson kinds, and answers 404 for a missing edition', () => {
    const {id} = notes.createWorkersNotesEdition({year: 2027, term: 1, startingLessonNumber: 1})
    expect(failure(() => notes.saveWorkersNotesBlocks(id, {blocks: [{kind: 'poem'}]}))).toMatchObject({
      status: 400,
      message: 'Invalid block kind',
    })
    expect(failure(() => notes.saveWorkersNotesLessons(id, {rows: [{kind: 'other'}]}))).toMatchObject({
      status: 400,
      message: 'Invalid lesson row kind',
    })
    expect(failure(() => notes.getWorkersNotesEdition(id + 1))).toMatchObject({status: 404})
  })

  it('banks a lesson’s Points line against its story', () => {
    const {id} = notes.createWorkersNotesEdition({year: 2027, term: 1, startingLessonNumber: 5})
    notes.saveBettyLukensStory(5, {title: 'Creation'})
    notes.saveWorkersNotesLessons(id, {rows: [{kind: 'regular', date: '2027-01-03', text: 'God made it all'}]})
    expect(notes.listBettyLukensStories()).toMatchObject([
      {number: 5, title: 'Creation', lastPoints: 'God made it all'},
    ])
  })
})

describe('yearly themes', () => {
  it('upserts a year and answers 404 / 400 as the routes did', () => {
    expect(failure(() => notes.getYearlyTheme(2027))).toMatchObject({status: 404, message: 'No theme for 2027'})
    expect(failure(() => notes.saveYearlyTheme(1800, {}))).toMatchObject({status: 400, message: 'Invalid year'})
    notes.saveYearlyTheme(2027, {songTitle: 'Victory'})
    notes.saveYearlyTheme(2027, {songTitle: 'Victory in Jesus'})
    expect(notes.listYearlyThemes()).toMatchObject([{year: 2027, songTitle: 'Victory in Jesus'}])
    notes.deleteYearlyTheme(2027)
    expect(notes.listYearlyThemes()).toEqual([])
  })
})
