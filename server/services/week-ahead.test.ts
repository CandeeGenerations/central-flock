import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'
import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))
vi.mock('./settings.js', () => ({getSetting: () => null}))

const {getWeekAhead} = await import('./week-ahead.js')

let ddl: string[]
let db: MemoryDb
beforeAll(async () => {
  ddl = await schemaDdl()
})
beforeEach(() => {
  holder.db = db = openMemoryDb(ddl)
})

// Thursday 2026-12-10 to Wednesday 2026-12-16: Sunday the 13th and Wednesday the 16th.
const week = {start: '2026-12-10', from: '2026-12-10T05:00:00.000Z', to: '2026-12-17T05:00:00.000Z'}

function setup() {
  const [am, pm, wed] = db
    .insert(schema.serviceTimes)
    .values([
      {name: 'Sunday 11:00am', dayOfWeek: 0, time: '11:00', sortOrder: 1},
      {name: 'Sunday 6:30pm', dayOfWeek: 0, time: '18:30', sortOrder: 2},
      {name: 'Wednesday 7:30pm', dayOfWeek: 3, time: '19:30', sortOrder: 3},
    ])
    .returning()
    .all()
  const person = (firstName: string, extra = {}) =>
    db
      .insert(schema.people)
      .values({
        firstName,
        lastName: 'Test',
        phoneNumber: `+1202555${firstName.length}0${firstName.charCodeAt(0)}`,
        ...extra,
      })
      .returning()
      .get()
  return {am, pm, wed, person}
}

describe('getWeekAhead', () => {
  it('lists each service time on its weekday, saying when the week has no Music Schedule', () => {
    setup()
    const {days, services} = getWeekAhead(week)
    expect(days).toEqual([
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
    ])
    expect(services.map((s) => [s.date, s.name, s.songs])).toEqual([
      ['2026-12-13', 'Sunday 11:00am', null],
      ['2026-12-13', 'Sunday 6:30pm', null],
      ['2026-12-16', 'Wednesday 7:30pm', null],
    ])
  })

  it('shows songs, a Special without its song, nursery and "not meeting"', () => {
    const {am, pm, person} = setup()
    const sched = db
      .insert(schema.schedules)
      .values({
        scheduleType: 'music_schedule',
        scopeKind: 'date_range',
        scopeStart: '2026-12-13',
        scopeEnd: '2026-12-19',
        scopeLabel: 'Week of December 13',
      })
      .returning()
      .get()
    const ms = db
      .insert(schema.musicSchedules)
      .values({scheduleId: sched.id, weekStart: '2026-12-13'})
      .returning()
      .get()
    const amSvc = db
      .insert(schema.musicScheduleServices)
      .values({musicScheduleId: ms.id, serviceTimeId: am.id, date: '2026-12-13'})
      .returning()
      .get()
    db.insert(schema.musicScheduleServices)
      .values({musicScheduleId: ms.id, serviceTimeId: pm.id, date: '2026-12-13', meeting: false})
      .run()
    db.insert(schema.musicScheduleLines)
      .values([
        {serviceId: amSvc.id, kind: 'song', freeSongTitle: 'It Is Well', sortOrder: 0},
        {serviceId: amSvc.id, kind: 'prose', text: 'Prayer', sortOrder: 1},
        {serviceId: amSvc.id, kind: 'song', freeSongTitle: 'Just As I Am', sortOrder: 2},
      ])
      .run()

    const jane = person('Jane')
    const specials = db
      .insert(schema.schedules)
      .values({
        scheduleType: 'special_music',
        scopeKind: 'date_range',
        scopeStart: '2026-12-01',
        scopeEnd: '2026-12-31',
        scopeLabel: 'December 2026',
      })
      .returning()
      .get()
    const sm = db
      .insert(schema.specialMusic)
      .values({date: '2026-12-13', serviceTimeId: am.id, type: 'duet', status: 'will_perform', songTitle: 'Secret'})
      .returning()
      .get()
    db.insert(schema.specialMusicPerformers).values({specialMusicId: sm.id, personId: jane.id}).run()
    db.update(schema.specialMusic).set({guestPerformers: '["Guest Singer"]'}).run()

    const bob = person('Bob')
    const worker = db.insert(schema.nurseryWorkers).values({personId: bob.id}).returning().get()
    const nursery = db
      .insert(schema.schedules)
      .values({scheduleType: 'nursery', scopeKind: 'monthly', month: 12, year: 2026, scopeLabel: 'December 2026'})
      .returning()
      .get()
    db.insert(schema.nurseryServiceConfig).values({serviceTimeId: am.id}).run()
    db.insert(schema.nurseryAssignments)
      .values({scheduleId: nursery.id, date: '2026-12-13', serviceTimeId: am.id, slot: 1, workerId: worker.id})
      .run()

    const {services} = getWeekAhead(week)
    const morning = services.find((s) => s.serviceTimeId === am.id)!
    expect(morning.songs).toEqual([
      {ref: '', title: 'It Is Well'},
      {ref: '', title: 'Just As I Am'},
    ])
    expect(morning.special).toEqual({
      id: sm.id,
      scheduleId: specials.id,
      type: 'duet',
      performers: ['Jane Test', 'Guest Singer'],
      doubleBooked: false,
    })
    expect(JSON.stringify(morning.special)).not.toContain('Secret')
    expect(morning.nursery).toEqual({scheduleId: nursery.id, workers: ['Bob Test']})
    expect(morning.hasNursery).toBe(true)
    expect(services.find((s) => s.serviceTimeId === pm.id)!.meeting).toBe(false)
    // Wednesday belongs to the same week, so it has a Music Schedule even without its own row.
    expect(services.find((s) => s.date === '2026-12-16')!.musicScheduleId).toBe(ms.id)
  })

  it('shows only Specials on a Special Music Schedule', () => {
    const {am} = setup()
    db.insert(schema.specialMusic)
      .values({date: '2026-12-13', serviceTimeId: am.id, type: 'solo', status: 'will_perform'})
      .run()
    const {services} = getWeekAhead(week)
    expect(services.find((s) => s.serviceTimeId === am.id)?.special ?? null).toBeNull()
  })

  it('finds birthdays and anniversaries across New Year', () => {
    const {person} = setup()
    person('Ann', {birthMonth: 1, birthDay: 2, birthYear: 1990})
    person('Ned', {anniversaryMonth: 12, anniversaryDay: 31})
    const {celebrations} = getWeekAhead({start: '2026-12-28', from: '2026-12-28T05:00:00Z', to: '2027-01-04T05:00:00Z'})
    expect(celebrations).toEqual([
      expect.objectContaining({name: 'Ned Test', date: '2026-12-31', kind: 'anniversary', count: null}),
      expect.objectContaining({name: 'Ann Test', date: '2027-01-02', kind: 'birthday', count: 37}),
    ])
  })

  it('shows a Feb 29 birthday on Mar 1 outside a leap year, and on Feb 29 in one', () => {
    const {person} = setup()
    person('Leah', {birthMonth: 2, birthDay: 29, birthYear: 2000})
    const plain = getWeekAhead({start: '2027-02-26', from: '2027-02-26T05:00:00Z', to: '2027-03-05T05:00:00Z'})
    expect(plain.celebrations).toEqual([expect.objectContaining({name: 'Leah Test', date: '2027-03-01', count: 27})])
    const leap = getWeekAhead({start: '2028-02-26', from: '2028-02-26T05:00:00Z', to: '2028-03-04T05:00:00Z'})
    expect(leap.celebrations).toEqual([expect.objectContaining({name: 'Leah Test', date: '2028-02-29', count: 28})])
  })

  it("lists scheduled messages stored in the messages table's own time format", () => {
    setup()
    const later = new Date(Date.now() + 2 * 3600_000)
    const start = later.toISOString().slice(0, 10)
    const from = `${start}T00:00:00.000Z`
    const to = new Date(Date.parse(from) + 7 * 86400_000).toISOString()
    const row = (at: Date) => ({
      content: 'Hi',
      status: 'scheduled' as const,
      totalRecipients: 3,
      scheduledAt: at.toISOString().replace('T', ' ').slice(0, 19),
    })
    db.insert(schema.messages)
      .values([row(later), row(new Date(Date.parse(to) + 3600_000))])
      .run()
    const {scheduledMessages} = getWeekAhead({start, from, to})
    expect(scheduledMessages.map((m) => m.scheduledAt)).toEqual([later.toISOString().replace('T', ' ').slice(0, 19)])
  })
})
