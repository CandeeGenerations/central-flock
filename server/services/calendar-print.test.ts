import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {HttpError} from '../lib/http-error.js'
import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// The Calendar Print services the server functions call, on a real in-memory database: validation,
// Events, Day Overrides and the History they record.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const print = await import('./calendar-print.js')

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
    if (error instanceof HttpError) return [error.status, error.message]
    throw error
  }
  throw new Error('expected an HttpError')
}

describe('calendar print', () => {
  it('answers the routes’ 400s, 404s and 409s', () => {
    expect(failure(() => print.getCalendarPrintPage(2027, 13))).toEqual([400, 'Invalid year or month'])
    expect(failure(() => print.createCalendarPrintEvent(2027, 1, {date: '2027-01-03'}))).toEqual([
      400,
      'date, title, and style are required',
    ])
    expect(
      failure(() => print.createCalendarPrintEvent(2027, 1, {date: '2027-01-03', title: 'x', style: 'big'})),
    ).toEqual([400, 'Invalid style'])
    expect(failure(() => print.updateCalendarPrintEvent(1, {}))).toEqual([404, 'Event not found'])
    expect(failure(() => print.deleteCalendarPrintDayOverride(1))).toEqual([404, 'Day override not found'])
    expect(failure(() => print.undoCalendarPrint())).toEqual([409, 'Nothing to undo'])
    expect(failure(() => print.getYearCopyPreview({from: '2027', to: '2027'}))).toEqual([
      400,
      'from and to years required',
    ])
  })

  it('adds, moves and deletes an Event, each one Change that undo reverses', () => {
    const event = print.createCalendarPrintEvent(2027, 1, {date: '2027-01-03', title: 'Revival', style: 'bold'})
    expect(print.getCalendarPrintPage(2027, 1).events.map((e) => e.title)).toEqual(['Revival'])

    // Moving it into February puts it on February's page.
    const moved = print.updateCalendarPrintEvent(event.id, {date: '2027-02-07'})
    expect(print.getCalendarPrintPage(2027, 2).events.map((e) => e.id)).toEqual([moved.id])
    expect(print.getCalendarPrintPage(2027, 1).events).toEqual([])

    expect(print.deleteCalendarPrintEvent(event.id)).toEqual({success: true})
    expect(print.undoCalendarPrint().description).toMatch(/^Deleted “Revival”/)
    expect(print.getCalendarPrintPage(2027, 2).events.map((e) => e.title)).toEqual(['Revival'])
    expect(print.getCalendarPrintHistory().canRedo).toBe(true)
  })

  it('reads the History a page at a time, newest first, with undo state and the current Change on every page', () => {
    for (let i = 1; i <= 5; i++) {
      print.createCalendarPrintEvent(2027, 1, {date: `2027-01-0${i}`, title: `Event ${i}`, style: 'regular'})
    }
    print.undoCalendarPrint() // "Added Event 5" is undone; "Added Event 4" is current

    // Baseline + 5 Changes = 6 entries, read 4 then 2.
    const first = print.getCalendarPrintHistory({limit: 4})
    expect(first.entries.map((e) => e.description)).toEqual([
      expect.stringMatching(/Event 5/),
      expect.stringMatching(/Event 4/),
      expect.stringMatching(/Event 3/),
      expect.stringMatching(/Event 2/),
    ])
    expect(first.entries[0].undone).toBe(true)
    expect(first.currentId).toBe(first.entries[1].id)
    expect(first).toMatchObject({canUndo: true, canRedo: true})
    expect(first.nextCursor).toBe(first.entries[3].id)

    const second = print.getCalendarPrintHistory({cursor: first.nextCursor, limit: 4})
    expect(second.entries).toHaveLength(2)
    expect(second.entries[1].isBaseline).toBe(true)
    expect(second.nextCursor).toBeNull()
    // The undo state and current Change are the same whichever page you read.
    expect(second).toMatchObject({canUndo: true, canRedo: true, currentId: first.currentId})
  })

  it('creates a Day Override once, then updates it', () => {
    const first = print.upsertCalendarPrintDayOverride(2027, 1, {
      date: '2027-01-03',
      inlineItemIds: [],
      showNoKaya: true,
    })
    expect(first.created).toBe(true)
    const again = print.upsertCalendarPrintDayOverride(2027, 1, {date: '2027-01-03', inlineItemIds: [1]})
    expect(again.created).toBe(false)
    expect(again.row).toMatchObject({id: first.row.id, inlineItemIds: '[1]', showNoKaya: true})
    expect(
      print.applyCalendarPrintDayOverride(2027, 1, {
        dates: ['2027-01-03', '2027-01-10'],
        inlineItemIds: [],
        sourceDate: '2027-01-03',
      }),
    ).toEqual({success: true, count: 2})
    expect(print.getCalendarPrintPage(2027, 1).dayOverrides).toEqual([])
  })
})
