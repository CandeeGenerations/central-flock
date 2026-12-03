import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'
import {HttpError} from '../lib/http-error.js'
import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// The Prayer Sheet services the Express routes and the server functions share, on a real in-memory
// database. The photo import is left to the live AI tests.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const sheet = await import('./prayer-sheet.js')

let db: MemoryDb
let ddl: string[]

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
})

function seedSettings() {
  db.insert(schema.prayerSheetSettings)
    .values({
      id: 1,
      title: 'Prayer Sheet',
      scriptureText: '',
      scriptureReference: '',
      colorSunday1: 'red',
      colorSunday2: 'orange',
      colorSunday3: 'green',
      colorSunday4: 'blue',
      colorSunday5: 'purple',
    })
    .run()
}

describe('editions', () => {
  it('colours an edition by which Sunday of the month it ends on', () => {
    seedSettings()
    const settings = sheet.getPrayerSheetSettings()
    expect(sheet.colorForDate(settings, '2026-12-06')).toBe('red')
    expect(sheet.colorForDate(settings, '2026-12-27')).toBe('blue')
  })

  it('carries the latest edition’s Sundays and entries forward into a new one', () => {
    seedSettings()
    const first = sheet.createPrayerSheetEdition({newSundayDate: '2026-12-06'})
    sheet.addPrayerSheetEntry(first.sundays[0].id, {text: 'The Smith family'})

    const second = sheet.createPrayerSheetEdition({newSundayDate: '2026-12-13'})
    expect(second.themeColor).toBe('orange')
    expect(second.sundays.map((s) => [s.sundayDate, s.entries.map((e) => e.text)])).toEqual([
      ['2026-12-06', ['The Smith family']],
      ['2026-12-13', []],
    ])
    expect(sheet.listPrayerSheetEditions({}).items.map((e) => e.latestDate)).toEqual(['2026-12-13', '2026-12-06'])
    expect(sheet.listPrayerSheetEditionYears()).toEqual(['2026'])
  })

  it('answers the routes’ 400s, 404 and the missing-settings 500', () => {
    const fail = (fn: () => unknown) => {
      try {
        fn()
      } catch (error) {
        if (error instanceof HttpError) return [error.status, error.message]
        throw error
      }
      return null
    }
    expect(fail(() => sheet.createPrayerSheetEdition({newSundayDate: '12/6'}))).toEqual([
      400,
      'newSundayDate (YYYY-MM-DD) required',
    ])
    expect(fail(() => sheet.createPrayerSheetEdition({newSundayDate: '2026-12-06'}))).toEqual([
      500,
      'Settings not found',
    ])
    expect(fail(() => sheet.getPrayerSheetEdition(1))).toEqual([404, 'Edition not found'])
    expect(fail(() => sheet.reorderPrayerSheetEntries(1, {orderedIds: ['a']}))).toEqual([
      400,
      'orderedIds must be a list of entry ids',
    ])
  })

  it('replaces the ministry items wholesale', () => {
    sheet.replacePrayerSheetMinistryItems([{text: 'Nursery', bold: true, sortOrder: 0}])
    sheet.replacePrayerSheetMinistryItems([
      {text: 'Choir', bold: false, sortOrder: 1},
      {text: 'Ushers', bold: false, sortOrder: 0},
    ])
    expect(sheet.listPrayerSheetMinistryItems().map((i) => i.text)).toEqual(['Ushers', 'Choir'])
  })
})
