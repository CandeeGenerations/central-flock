import {describe, expect, it} from 'vitest'

import {formatTime, parseTimeInput} from './time-picker'

describe('parseTimeInput', () => {
  it.each([
    ['7:30 PM', '19:30'],
    ['7:30pm', '19:30'],
    ['7p', '19:00'],
    ['12 am', '00:00'],
    ['12pm', '12:00'],
    ['19:30', '19:30'],
    ['1930', '19:30'],
    ['730', '07:30'],
    ['7', '07:00'],
    ['09:05:00', '09:05'],
    ['noon', '12:00'],
    ['Midnight', '00:00'],
  ])('reads %s as %s', (typed, stored) => expect(parseTimeInput(typed)).toBe(stored))

  it.each(['', '25:00', '13pm', '7:75', 'soon'])('refuses %j', (typed) => expect(parseTimeInput(typed)).toBeNull())
})

describe('formatTime', () => {
  it('shows a 12-hour time', () => {
    expect(formatTime('00:15')).toBe('12:15 AM')
    expect(formatTime('12:00')).toBe('12:00 PM')
    expect(formatTime('19:30')).toBe('7:30 PM')
    expect(formatTime('')).toBe('')
  })
})
