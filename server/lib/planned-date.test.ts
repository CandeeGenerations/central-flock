import {describe, expect, it} from 'vitest'

import {plannedDateFromNotes, plannedDateOf} from './planned-date.js'

describe('plannedDateFromNotes', () => {
  it('reads the forms a Bot writes', () => {
    expect(plannedDateFromNotes('Planned for Tue Jan 19, 2027 (Jan theme: Old Paths, New Year).')).toBe('2027-01-19')
    expect(plannedDateFromNotes('Topic: hope. planned for January 5 2027')).toBe('2027-01-05')
    expect(plannedDateFromNotes('Planned for: Sat, Jan 2nd, 2027')).toBe('2027-01-02')
  })

  it('finds nothing without a real day', () => {
    expect(plannedDateFromNotes(null)).toBeNull()
    expect(plannedDateFromNotes('Topic: hope')).toBeNull()
    expect(plannedDateFromNotes('Planned for Feb 30, 2027')).toBeNull()
  })
})

describe('plannedDateOf', () => {
  it('prefers the stored date, and treats a cleared one as none', () => {
    const notes = 'Planned for Tue Jan 19, 2027'
    expect(plannedDateOf({plannedDate: '2027-02-01', notes})).toBe('2027-02-01')
    expect(plannedDateOf({plannedDate: null, notes})).toBe('2027-01-19')
    expect(plannedDateOf({plannedDate: '', notes})).toBeNull()
  })
})
