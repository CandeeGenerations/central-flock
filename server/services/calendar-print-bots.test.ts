import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// Calendar Print for Bots (plans/central-flock-mcp.md decisions 24, 25, 28), on a real in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const bots = await import('./calendar-print-bots.js')
const print = await import('./calendar-print.js')

const ORIGIN = 'https://flock.example'
let db: MemoryDb
let ddl: string[]

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
})

const history = () => print.getCalendarPrintHistory().entries.map((e) => e.description)

describe('Calendar Print for Bots', () => {
  it('lists Events in a range with their times and stamps, leaving Unconfirmed ones out unless asked', () => {
    const dinner = bots.createEventForBot(ORIGIN, 'Grok', {date: '2027-01-09', title: 'Fellowship Dinner\n\n6 pm'})
    bots.createEventForBot(ORIGIN, 'Grok', {date: '2027-01-16', title: 'Youth Saturation', unconfirmed: true})
    bots.createEventForBot(ORIGIN, 'Grok', {date: '2027-03-01', title: 'Outside the range'})

    const {events} = bots.listEventsForBot(ORIGIN, {from: '2027-01-01', to: '2027-01-31'})
    expect(events).toEqual([
      {
        id: dinner.id,
        date: '2027-01-09',
        title: 'Fellowship Dinner\n\n6 pm',
        name: 'Fellowship Dinner',
        unconfirmed: false,
        bold: false,
        allDay: false,
        time: '6 pm',
        start: '18:00',
        end: null,
        link: `${ORIGIN}/calendar/print?month=2027-01`,
        stamp: `Central Flock event ${dinner.id} · ${ORIGIN}/calendar/print?month=2027-01`,
      },
    ])
    const all = bots.listEventsForBot(ORIGIN, {from: '2027-01-01', to: '2027-01-31', includeUnconfirmed: true})
    expect(all.events.map((e) => [e.name, e.unconfirmed])).toEqual([
      ['Fellowship Dinner', false],
      ['Youth Saturation', true],
    ])
  })

  it('defaults to today and the next 90 days, and refuses a backwards or too-long range', () => {
    expect(bots.listEventsForBot(ORIGIN, {}, new Date('2027-01-10T15:00:00Z'))).toMatchObject({
      from: '2027-01-10',
      to: '2027-04-10',
    })
    expect(() => bots.listEventsForBot(ORIGIN, {from: '2027-02-01', to: '2027-01-01'})).toThrow(/before/)
    expect(() => bots.listEventsForBot(ORIGIN, {from: '2027-01-01', to: '2028-06-01'})).toThrow(/400/)
  })

  it("words each Change with the Bot's name, so History shows what it did and can undo it", () => {
    const event = bots.createEventForBot(ORIGIN, 'Grok', {
      date: '2027-01-16',
      title: 'Youth Saturation',
      unconfirmed: true,
    })
    const {before, event: after} = bots.updateEventForBot(ORIGIN, 'Grok', {
      id: event.id,
      date: '2027-01-09',
      unconfirmed: false,
    })
    expect(before).toMatchObject({date: '2027-01-16', unconfirmed: true})
    expect(after).toMatchObject({date: '2027-01-09', unconfirmed: false, title: 'Youth Saturation'})
    expect(history()[0]).toMatch(/^Edited “Youth Saturation” — moved from Sat, Jan 16 to Sat, Jan 9.* \(by Grok\)$/)
    expect(history()[1]).toBe('Added “* Youth Saturation” on Sat, Jan 16 (by Grok)')

    // A Change made in the editor carries no name.
    print.createCalendarPrintEvent(2027, 1, {date: '2027-01-02', title: 'Mine', style: 'regular'})
    expect(history()[0]).toBe('Added “Mine” on Sat, Jan 2')

    print.undoCalendarPrint()
    print.undoCalendarPrint()
    expect(bots.lookupEventsForBot(ORIGIN, [event.id]).results[0]).toMatchObject({
      removed: false,
      event: {date: '2027-01-16', unconfirmed: true},
    })
  })

  it('keeps the unconfirmed mark through a rename unless told otherwise', () => {
    const event = bots.createEventForBot(ORIGIN, 'Grok', {date: '2027-01-16', title: 'Youth Day', unconfirmed: true})
    expect(bots.updateEventForBot(ORIGIN, 'Grok', {id: event.id, title: 'Youth Saturation'}).event.title).toBe(
      '* Youth Saturation',
    )
  })

  it('answers a deleted Event as removed, and a missing one as not found', () => {
    const kept = bots.createEventForBot(ORIGIN, 'Grok', {date: '2027-01-09', title: 'Kept'})
    const gone = bots.createEventForBot(ORIGIN, 'Grok', {date: '2027-01-10', title: 'Gone', bold: true})
    expect(bots.deleteEventForBot(ORIGIN, 'Grok', gone.id)).toMatchObject({name: 'Gone', bold: true})
    expect(bots.lookupEventsForBot(ORIGIN, [gone.id, kept.id]).results).toEqual([
      {id: gone.id, removed: true},
      {id: kept.id, removed: false, event: expect.objectContaining({name: 'Kept'})},
    ])
    expect(() => bots.updateEventForBot(ORIGIN, 'Grok', {id: gone.id, title: 'x'})).toThrow(/not found/)
  })
})
