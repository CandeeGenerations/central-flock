import fs from 'node:fs'
import path from 'node:path'
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'
import {HttpError} from '../lib/http-error.js'
import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// The Music Schedule services the Express routes and the server functions share: the statuses and
// messages they answer with, on a real in-memory database.

const holder = vi.hoisted(() => {
  process.env.UPLOADS_DIR = `${process.env.TMPDIR ?? '/tmp'}/central-flock-music-test-${process.pid}`
  return {db: null as unknown, transcribe: vi.fn()}
})
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))
vi.mock('./music-schedule-scan.js', () => ({transcribeSchedulePhotos: holder.transcribe}))

const weeks = await import('./music-schedules.js')
const scans = await import('./music-scans.js')

let db: MemoryDb
let ddl: string[]

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  holder.transcribe.mockReset()
  db.insert(schema.serviceTimes)
    .values([{id: 1, name: 'Wednesday Evening', dayOfWeek: 3, time: '19:30', active: true, sortOrder: 0}])
    .run()
})

/** The HttpError a call throws, as {status, message, extra}. */
function failure(fn: () => unknown) {
  try {
    fn()
  } catch (error) {
    if (error instanceof HttpError) return {status: error.status, message: error.message, extra: error.extra}
    throw error
  }
  throw new Error('expected an HttpError')
}

describe('music weeks', () => {
  it('creates a week and refuses a second one for the same Sunday with its id', () => {
    const created = weeks.createMusicWeek({weekStart: '2026-11-25'})
    expect(created).toMatchObject({weekStart: '2026-11-22', status: 'draft'})
    expect(failure(() => weeks.createMusicWeek({weekStart: '2026-11-22'}))).toMatchObject({
      status: 409,
      extra: {weekId: created.id},
    })
  })

  it('answers the routes’ 400s and 404s', () => {
    expect(failure(() => weeks.createMusicWeek({weekStart: 'nope'}))).toEqual({
      status: 400,
      message: 'weekStart (YYYY-MM-DD) is required',
      extra: undefined,
    })
    expect(failure(() => weeks.getMusicWeek(999))).toMatchObject({status: 404, message: 'Week not found'})
    const {id} = weeks.createMusicWeek({weekStart: '2026-11-22'})
    expect(failure(() => weeks.updateMusicWeek(id, {status: 'done'}))).toMatchObject({status: 400})
    expect(failure(() => weeks.copyMusicWeek(id, {weekStart: '2026-11-22'}))).toMatchObject({
      status: 409,
      message: 'That is the week being copied',
    })
    expect(failure(() => weeks.updateMusicService(id, 999, {}))).toMatchObject({
      status: 404,
      message: 'Service not found',
    })
  })

  it('copies a week onto another Sunday, keeping the weekday', () => {
    const {id} = weeks.createMusicWeek({weekStart: '2026-11-22'})
    weeks.updateMusicWeek(id, {note: 'Thanksgiving'})
    const copy = weeks.copyMusicWeek(id, {weekStart: '2026-12-06'})
    const week = weeks.getMusicWeek(copy.id)
    expect(week.note).toBe('Thanksgiving')
    expect(week.services.map((s) => s.date)).toEqual(['2026-12-09'])
    expect(weeks.listMusicWeekYears()).toEqual([2026])
  })

  it('deletes a week, then answers 404 for it', () => {
    const {id} = weeks.createMusicWeek({weekStart: '2026-11-22'})
    weeks.deleteMusicWeek(id)
    expect(failure(() => weeks.deleteMusicWeek(id))).toMatchObject({status: 404})
  })
})

describe('music scans', () => {
  const photo = `data:image/jpeg;base64,${Buffer.from('jpeg').toString('base64')}`

  it('checks the photos before saving anything', () => {
    expect(() => scans.parseScanPhotos([])).toThrow('photos must be 1–6 image data URLs')
    expect(() => scans.parseScanPhotos(['data:text/plain;base64,eA=='])).toThrow(
      'Each photo must be a JPEG, PNG, GIF or WebP data URL',
    )
    expect(scans.parseScanPhotos([photo])).toEqual([{mediaType: 'image/jpeg', data: 'anBlZw=='}])
  })

  it('answers a failed read (a sandbox refusal) with 502 and its message, and removes the photos', async () => {
    holder.transcribe.mockRejectedValue(new Error('AI is turned off in this sandbox'))
    const error = await scans.createMusicScan({photos: [photo]}).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(HttpError)
    expect(error).toMatchObject({
      status: scans.SCAN_READ_FAILED_STATUS,
      message: 'Couldn’t read the photos: AI is turned off in this sandbox',
    })
    const dir = path.join(process.env.UPLOADS_DIR!, 'music-scans')
    expect(fs.readdirSync(dir)).toEqual([])
    fs.rmSync(process.env.UPLOADS_DIR!, {recursive: true, force: true})
  })

  it('answers 404 for a scan that does not exist', () => {
    expect(failure(() => scans.getMusicScan(1))).toMatchObject({status: 404, message: 'Scan not found'})
    expect(failure(() => scans.discardMusicScan(1))).toMatchObject({status: 404})
    expect(scans.listMusicScans()).toEqual([])
  })
})
