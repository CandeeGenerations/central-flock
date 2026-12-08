import {describe, expect, it, vi} from 'vitest'

import {HttpError} from '../lib/http-error.js'
import {sendFailureMessage, sendScheduleImage} from './schedule-send-image.js'
import {checkScope, dayDelta, firstSundayOnOrAfter, parseGuests, shiftDate} from './schedules.js'
import {scholarCount} from './sunday-school-rolls.js'

// settings.ts reads the database on import; these tests don't reach it.
vi.mock('./settings.js', () => ({getSetting: () => '', setSetting: () => {}}))

describe('schedules duplicate dates', () => {
  it('counts whole days between two dates, across a DST change', () => {
    expect(dayDelta('2026-03-01', '2026-03-15')).toBe(14)
    expect(dayDelta('2026-03-15', '2026-03-01')).toBe(-14)
  })

  it('shifts a date by days, across month ends', () => {
    expect(shiftDate('2026-01-25', 14)).toBe('2026-02-08')
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('finds the first Sunday on or after a date', () => {
    expect(firstSundayOnOrAfter('2026-12-06')).toBe('2026-12-06')
    expect(firstSundayOnOrAfter('2026-12-03')).toBe('2026-12-06')
  })
})

describe('schedules scope check', () => {
  it('passes an ordered YYYY-MM-DD range', () => {
    expect(checkScope({scopeStart: '2026-01-01', scopeEnd: '2026-06-30'})).toEqual({
      scopeStart: '2026-01-01',
      scopeEnd: '2026-06-30',
    })
  })

  it('answers a missing, malformed or reversed range with a 400', () => {
    for (const b of [{}, {scopeStart: '2026-1-1', scopeEnd: '2026-06-30'}]) {
      expect(() => checkScope(b)).toThrow('scopeStart and scopeEnd are required (YYYY-MM-DD)')
    }
    try {
      checkScope({scopeStart: '2026-07-01', scopeEnd: '2026-06-30'})
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(HttpError)
      expect((e as HttpError).status).toBe(400)
      expect((e as HttpError).message).toBe('scopeStart must be on or before scopeEnd')
    }
  })
})

describe('schedules guest performers', () => {
  it('reads a JSON list of names and ignores anything else', () => {
    expect(parseGuests('["Ann","Bo"]')).toEqual(['Ann', 'Bo'])
    expect(parseGuests('["Ann",3]')).toEqual(['Ann'])
    expect(parseGuests('{}')).toEqual([])
    expect(parseGuests('not json')).toEqual([])
  })
})

describe('schedule send-image', () => {
  it('refuses a call without an image or recipients before touching anything', async () => {
    await expect(sendScheduleImage({recipientIds: [1]}, 'schedules')).rejects.toThrow(
      'imageData and recipientIds are required',
    )
    await expect(sendScheduleImage({imageData: 'x', recipientIds: []}, 'nursery')).rejects.toThrow(
      'imageData and recipientIds are required',
    )
  })

  it('reports a failure with its cause', () => {
    expect(sendFailureMessage(new Error('Bridge down', {cause: new Error('ECONNREFUSED')}))).toBe(
      'Bridge down (ECONNREFUSED)',
    )
    expect(sendFailureMessage('plain')).toBe('plain')
    expect(sendFailureMessage(undefined)).toBe('Send failed (no error message)')
  })
})

describe('sunday school roll scholar count', () => {
  it('counts non-blank roster lines', () => {
    expect(scholarCount('Ann\n\n  \nBo\n')).toBe(2)
    expect(scholarCount('')).toBe(0)
  })
})
