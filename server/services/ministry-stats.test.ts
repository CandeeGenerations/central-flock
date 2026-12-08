import Database from 'better-sqlite3'
import {generateSQLiteDrizzleJson, generateSQLiteMigration} from 'drizzle-kit/api'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'
import {HttpError} from '../lib/http-error.js'

// The Attendance, Sunday School stats and Fill America services against an in-memory DB built from
// the current Drizzle schema (old migrations don't replay from empty), swapped in for the stub.
const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const attendance = await import('./attendance.js')
const ss = await import('./sunday-school-stats.js')
const fa = await import('./fill-america.js')

type Db = ReturnType<typeof drizzle<typeof schema>>
let db: Db
let ddl: string[]

beforeAll(async () => {
  ddl = await generateSQLiteMigration(await generateSQLiteDrizzleJson({}), await generateSQLiteDrizzleJson(schema))
})

beforeEach(() => {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  for (const stmt of ddl) sqlite.exec(stmt)
  db = drizzle(sqlite, {schema})
  holder.db = db
})

/** The HttpError a call throws, for checking status and message together. */
function failure(fn: () => unknown): {status: number; message: string; extra?: Record<string, unknown>} {
  try {
    fn()
  } catch (error) {
    if (error instanceof HttpError) return {status: error.status, message: error.message, extra: error.extra}
    throw error
  }
  throw new Error('expected an HttpError')
}

describe('attendance', () => {
  beforeEach(() => {
    db.insert(schema.serviceTimes)
      .values([
        {id: 1, name: 'Sunday School', dayOfWeek: 0, time: '09:45', sortOrder: 1},
        {id: 2, name: 'Sunday Morning', dayOfWeek: 0, time: '11:00', sortOrder: 2},
      ])
      .run()
    db.insert(schema.serviceRecords)
      .values([
        {id: 1, serviceTimeId: 1, serviceDate: '2026-11-01', attendance: 40, streaming: null},
        {id: 2, serviceTimeId: 2, serviceDate: '2026-11-01', attendance: 100, streaming: 20},
        {id: 3, serviceTimeId: 2, serviceDate: '2026-12-06', attendance: null, streaming: 30},
        {id: 4, serviceTimeId: 1, serviceDate: '2025-12-28', attendance: 35, streaming: 5},
      ])
      .run()
  })

  it('sums a metric per date across services, skipping records that lack it', () => {
    expect(attendance.attendanceSeries({metric: 'attendance'}).points).toEqual([
      {date: '2025-12-28', value: 35},
      {date: '2026-11-01', value: 140},
    ])
    expect(attendance.attendanceSeries({metric: 'total', serviceTimeId: '2', from: '2026-01-01'})).toEqual({
      metric: 'total',
      serviceTimeId: '2',
      points: [
        {date: '2026-11-01', value: 120},
        {date: '2026-12-06', value: 30},
      ],
    })
    // An unknown metric reads as attendance; a bad date is ignored rather than refused.
    expect(attendance.attendanceSeries({metric: 'nope', to: '12/31/2026'}).metric).toBe('attendance')
    expect(attendance.attendanceSeries({metric: 'nope', to: '12/31/2026'}).points).toHaveLength(2)
  })

  it('summarises this month and this year (UTC) per metric', () => {
    const now = new Date('2026-12-07T12:00:00Z')
    const all = attendance.attendanceSummary({}, now)
    expect(all.monthStart).toBe('2026-12-01')
    expect(all.yearStart).toBe('2026-01-01')
    expect(all.metrics.streaming).toEqual({
      month: {total: 30, count: 1, avg: 30},
      year: {total: 50, count: 2, avg: 25},
    })
    expect(all.metrics.attendance.month).toEqual({total: 0, count: 0, avg: 0})
    expect(attendance.attendanceSummary({serviceTimeId: '1'}, now).metrics.total.year).toEqual({
      total: 40,
      count: 1,
      avg: 40,
    })
  })

  it('records an admin correction as the latest value and in the history', () => {
    expect(attendance.correctRecord(2, {streaming: 25})).toEqual({
      id: 2,
      attendance: 100,
      streaming: 25,
      enteredBy: 'Admin',
    })
    const history = attendance.recordHistory(2)
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({recorderName: 'Admin', kind: 'correction', attendance: 100, streaming: 25})
    expect(failure(() => attendance.correctRecord(2, {attendance: -1}))).toEqual({
      status: 400,
      message: 'attendance/streaming must be integers 0–100000 or null',
      extra: undefined,
    })
    expect(failure(() => attendance.correctRecord(99, {attendance: 1})).status).toBe(404)
  })

  it('refuses to delete a service time that has records, naming them', () => {
    expect(failure(() => attendance.deleteServiceTime(1))).toEqual({
      status: 409,
      message: 'has 2 attendance records — retire it instead',
      extra: {recordCount: 2, references: [{label: 'attendance records', n: 2}]},
    })
    expect(failure(() => attendance.deleteServiceTime(Number('x'))).message).toBe('bad id')
  })

  it('gives a new recorder a link token and a regenerate a different one', () => {
    const recorder = attendance.createRecorder({name: '  Usher  '})
    expect(recorder.name).toBe('Usher')
    expect(recorder.token).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(attendance.regenerateRecorderToken(recorder.id).token).not.toBe(recorder.token)
    expect(failure(() => attendance.createRecorder({name: ' '})).message).toBe('name required')
  })
})

describe('sunday school stats', () => {
  beforeEach(() => {
    db.insert(schema.sundaySchoolDepartments)
      .values([
        {id: 1, name: 'Primary', sortOrder: 0},
        {id: 2, name: 'Juniors', sortOrder: 1, active: false},
      ])
      .run()
  })

  it('saves a cell, clears it when both are blank, and accepts only Sundays', () => {
    expect(ss.saveCount({weekOf: '2026-10-04', departmentId: 1, girls: 5, boys: ''})).toMatchObject({
      girls: 5,
      boys: null,
    })
    expect(ss.saveCount({weekOf: '2026-10-04', departmentId: 1, girls: null, boys: null})).toEqual({
      weekOf: '2026-10-04',
      departmentId: 1,
      girls: null,
      boys: null,
    })
    expect(ss.quarterGrid({year: '2026', quarter: '4'}).counts).toEqual([])
    expect(failure(() => ss.saveCount({weekOf: '2026-10-05', departmentId: 1})).message).toBe('weekOf must be a Sunday')
  })

  it('counts weeks, not rows, in the summary, and sums departments in the series', () => {
    ss.saveCount({weekOf: '2026-10-04', departmentId: 1, girls: 5, boys: 4})
    ss.saveCount({weekOf: '2026-10-04', departmentId: 2, girls: 2, boys: null})
    ss.saveCount({weekOf: '2026-10-11', departmentId: 1, girls: null, boys: 3})
    ss.saveCount({weekOf: '2026-03-01', departmentId: 1, girls: 1, boys: 1})

    expect(ss.sundaySchoolSeries({}).points).toEqual([
      {date: '2026-03-01', value: 2},
      {date: '2026-10-04', value: 11},
      {date: '2026-10-11', value: 3},
    ])
    expect(ss.sundaySchoolSeries({metric: 'girls', departmentId: '1'}).points).toEqual([
      {date: '2026-03-01', value: 1},
      {date: '2026-10-04', value: 5},
    ])

    const summary = ss.sundaySchoolSummary({}, new Date('2026-12-07T12:00:00Z'))
    expect(summary.quarter).toBe(4)
    expect(summary.quarterStart).toBe('2026-10-04')
    expect(summary.metrics.total.quarter).toEqual({total: 14, count: 2, avg: 7})
    expect(summary.metrics.total.year).toEqual({total: 16, count: 3, avg: 5})
  })

  it('shows a retired department in the grid only where the quarter has its data', () => {
    expect(ss.quarterGrid({year: '2026', quarter: '4'}).departments.map((d) => d.name)).toEqual(['Primary'])
    ss.saveCount({weekOf: '2026-10-04', departmentId: 2, girls: 2, boys: null})
    expect(ss.quarterGrid({year: '2026', quarter: '4'}).departments.map((d) => d.name)).toEqual(['Primary', 'Juniors'])
    expect(ss.listYears(new Date('2026-12-07T12:00:00Z'))).toEqual([2027, 2026])
    expect(failure(() => ss.quarterGrid({year: '2026', quarter: '5'})).status).toBe(400)
  })
})

describe('fill america', () => {
  /** Two households on a spring campaign, then a fall one that copies the roster forward. */
  function seed() {
    const a = fa.createHousehold({name: 'Adams'})
    const b = fa.createHousehold({name: 'Baker'})
    const spring = fa.createCampaign({startDate: '2026-04-05', endDate: '2026-04-19'})
    fa.saveRosterEntry(spring.id, a.id, {size: 3, goal: 100})
    fa.saveRosterEntry(spring.id, b.id, {size: 2})
    fa.saveTracts(spring.id, {householdId: a.id, weekNo: 1, tracts: 40})
    fa.saveTracts(spring.id, {householdId: a.id, weekNo: 3, tracts: 10})
    fa.saveTracts(spring.id, {householdId: b.id, weekNo: 2, tracts: 0})
    fa.saveDoorHangers(spring.id, 2, {doorHangers: 200})
    const fall = fa.createCampaign({startDate: '2026-09-06', endDate: '2026-09-20', title: 'Fall push'})
    fa.saveTracts(fall.id, {householdId: b.id, weekNo: 1, tracts: 25})
    return {a, b, spring, fall}
  }

  it('derives weekly tracts and unique participants and copies the roster forward', () => {
    const {spring, fall} = seed()
    const detail = fa.getCampaign(spring.id)
    expect(detail.campaign.season).toBe('spring')
    expect(detail.weeks.map((w) => [w.weekNo, w.tracts, w.uniqueParticipants, w.doorHangers])).toEqual([
      [1, 40, 3, null],
      [2, 0, 0, 200],
      [3, 10, 0, null],
    ])
    expect(detail.totals).toEqual({uniqueParticipants: 3, tracts: 50, doorHangers: 200, rosterGoal: 100})

    const fallDetail = fa.getCampaign(fall.id)
    expect(fallDetail.roster.map((r) => [r.householdName, r.size, r.goal, r.total])).toEqual([
      ['Adams', 3, 100, 0],
      ['Baker', 2, null, 25],
    ])
    expect(fa.listCampaigns().map((c) => c.title)).toEqual(['Fall push', 'Apr 5 – Apr 19, 2026'])
  })

  it('plots one point per campaign, and drops whole-church metrics under a household filter', () => {
    const {a} = seed()
    expect(fa.fillAmericaSeries({}).points.map((p) => p.value)).toEqual([50, 25])
    expect(fa.fillAmericaSeries({metric: 'uniqueParticipants', season: 'fall'}).points.map((p) => p.value)).toEqual([2])
    expect(fa.fillAmericaSeries({metric: 'doorHangers', householdId: String(a.id)}).points.map((p) => p.value)).toEqual(
      [null, null],
    )
  })

  it('summarises the latest campaign, this year and all time', () => {
    seed()
    const summary = fa.fillAmericaSummary({}, new Date('2026-12-07T12:00:00Z'))
    expect(summary.latest?.title).toBe('Fall push')
    expect(summary.metrics.tracts).toEqual({
      latest: 25,
      year: {total: 75, campaigns: 2, avg: 38},
      allTime: {total: 75, campaigns: 2, avg: 38},
    })
    // Door hangers: only the spring campaign recorded any, so the average is over one campaign.
    expect(summary.metrics.doorHangers.year).toEqual({total: 200, campaigns: 1, avg: 200})
    expect(fa.fillAmericaSummary({}, new Date('2027-01-07T12:00:00Z')).metrics.tracts.year).toEqual({
      total: null,
      campaigns: 0,
      avg: 0,
    })
  })

  it('ranks households and single efforts, leaving retired households off', () => {
    const {b} = seed()
    expect(fa.leaderboard({}).rows).toEqual([
      expect.objectContaining({householdName: 'Adams', tracts: 50, campaigns: 1, avg: 50}),
      expect.objectContaining({householdName: 'Baker', tracts: 25, campaigns: 1, avg: 25}),
    ])
    expect(fa.leaderboard({scope: 'effort', limit: '1'})).toEqual({
      scope: 'effort',
      rows: [expect.objectContaining({householdName: 'Adams', tracts: 50, campaignTitle: 'Apr 5 – Apr 19, 2026'})],
    })
    fa.updateHousehold(b.id, {active: false})
    expect(fa.leaderboard({}).rows.map((r) => r.householdName)).toEqual(['Adams'])
  })

  it('refuses to shorten a campaign over recorded weeks, a clashing start, and a used household delete', () => {
    const {a, spring} = seed()
    expect(failure(() => fa.updateCampaign(spring.id, {endDate: '2026-04-12'}))).toEqual({
      status: 409,
      message: 'week 3 (2026-04-19) has recorded data — clear it first',
      extra: undefined,
    })
    expect(failure(() => fa.createCampaign({startDate: '2026-04-05', endDate: '2026-04-19'})).status).toBe(409)
    expect(failure(() => fa.deleteHousehold(a.id))).toEqual({
      status: 409,
      message: 'is on 2 campaign roster(s) — retire it instead',
      extra: {campaignCount: 2},
    })
    expect(failure(() => fa.getCampaign(999)).status).toBe(404)
  })

  it('answers a roster save with whether it created the entry', () => {
    const {a, spring} = seed()
    const c = fa.createHousehold({name: 'Clark'})
    expect(fa.saveRosterEntry(spring.id, c.id, {size: 0}).created).toBe(true)
    expect(fa.saveRosterEntry(spring.id, a.id, {size: 4}).created).toBe(false)
    expect(fa.getCampaign(spring.id).roster.map((r) => [r.householdName, r.size])).toEqual([
      ['Adams', 4],
      ['Baker', 2],
      ['Clark', 1],
    ])
  })
})
