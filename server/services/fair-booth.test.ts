import {describe, expect, it, vi} from 'vitest'

import {
  defaultScopeLabel,
  isFridayDate,
  nextDisplayRow,
  plusDays,
  signupFieldProblem,
  slotIdxFor,
  slotsForDate,
} from './fair-booth.js'

// settings.ts reads the database on import; these tests don't reach it.
vi.mock('./settings.js', () => ({getSetting: () => '', setSetting: () => {}}))

describe('fair booth dates', () => {
  it('accepts only a well-formed Friday', () => {
    expect(isFridayDate('2026-08-07')).toBe(true)
    expect(isFridayDate('2026-08-08')).toBe(false)
    expect(isFridayDate('2026-8-7')).toBe(false)
    expect(isFridayDate('')).toBe(false)
  })

  it('adds days across month and year ends', () => {
    expect(plusDays('2026-08-07', 8)).toBe('2026-08-15')
    expect(plusDays('2026-08-28', 8)).toBe('2026-09-05')
    expect(plusDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('labels the nine fair days, naming the end month only when it differs', () => {
    expect(defaultScopeLabel('2026-08-07')).toBe('August 7–15, 2026')
    expect(defaultScopeLabel('2026-08-28')).toBe('August 28–September 5, 2026')
  })
})

describe('fair booth slots', () => {
  it('gives Sun, Tue and Sat two slots and every other day one', () => {
    const two = [
      {startMinute: 840, endMinute: 1080},
      {startMinute: 1080, endMinute: 1320},
    ]
    expect(slotsForDate('2026-08-09')).toEqual(two) // Sunday
    expect(slotsForDate('2026-08-11')).toEqual(two) // Tuesday
    expect(slotsForDate('2026-08-08')).toEqual(two) // Saturday
    expect(slotsForDate('2026-08-07')).toEqual([{startMinute: 1020, endMinute: 1320}]) // Friday
  })

  it('puts a signup in the slot it overlaps most, the first on a tie', () => {
    const slots = slotsForDate('2026-08-09')
    expect(slotIdxFor(840, 1080, slots)).toBe(0)
    expect(slotIdxFor(1080, 1320, slots)).toBe(1)
    expect(slotIdxFor(1020, 1200, slots)).toBe(1)
    expect(slotIdxFor(1020, 1140, slots)).toBe(0)
    expect(slotIdxFor(1020, 1320, slotsForDate('2026-08-07'))).toBe(0)
  })
})

describe('fair booth signup checks', () => {
  const ok = {personId: 1, dayDate: '2026-08-07', startMinute: 1020, endMinute: 1320, shiftRole: 'worker' as const}

  it('passes a well-formed signup', () => {
    expect(signupFieldProblem(ok)).toBeNull()
  })

  it('answers each bad field with the message the route sent', () => {
    expect(signupFieldProblem({...ok, dayDate: ''})).toBe('dayDate required (YYYY-MM-DD)')
    expect(signupFieldProblem({...ok, startMinute: 1025})).toBe('start/end minute must be 30-min aligned')
    expect(signupFieldProblem({...ok, endMinute: 1020})).toBe('endMinute must be > startMinute')
    expect(signupFieldProblem({...ok, shiftRole: 'boss' as never})).toBe('invalid shiftRole')
  })
})

describe('fair booth display row', () => {
  it('moves up to no lower than 0, down by one, and resets to automatic', () => {
    expect(nextDisplayRow(null, 'up')).toBe(0)
    expect(nextDisplayRow(2, 'up')).toBe(1)
    expect(nextDisplayRow(null, 'down')).toBe(1)
    expect(nextDisplayRow(3, 'reset')).toBeNull()
    expect(nextDisplayRow(3, 'sideways')).toBe(3)
  })
})

describe('fair booth reminder poller', () => {
  it('keeps one timer per process, which a stop clears', async () => {
    const {startFairBoothReminderScheduler, stopFairBoothReminderScheduler} = await import('./fair-booth-reminders.js')
    const setSpy = vi.spyOn(globalThis, 'setInterval')
    const clearSpy = vi.spyOn(globalThis, 'clearInterval')
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {}) // the first tick reaches the stubbed DB
    const noSend = async () => {}
    startFairBoothReminderScheduler(noSend, 60_000)
    startFairBoothReminderScheduler(noSend, 60_000)
    expect(setSpy).toHaveBeenCalledTimes(2)
    // The second start replaced the first timer instead of running beside it.
    expect(clearSpy).toHaveBeenCalledWith(setSpy.mock.results[0].value)
    const state = (globalThis as unknown as Record<symbol, {intervalId: unknown}>)[
      Symbol.for('central-flock.fair-booth-reminder-poller')
    ]
    expect(state.intervalId).toBe(setSpy.mock.results[1].value)
    stopFairBoothReminderScheduler()
    expect(state.intervalId).toBeNull()
    vi.restoreAllMocks()
  })
})
