import {describe, expect, it} from 'vitest'

import {deriveStatusFromDate, parseList, sheetMusicFileName, validateCreate} from './specials.js'

describe('specials validateCreate', () => {
  const ok = {date: '2026-12-06', serviceTimeId: 2, type: 'solo'}

  it('accepts a minimal special, and a one-off service with a label', () => {
    expect(validateCreate(ok)).toEqual(ok)
    expect(typeof validateCreate({...ok, serviceTimeId: null, serviceLabel: 'Revival'})).toBe('object')
  })

  it('answers each bad field with the route message', () => {
    expect(validateCreate(undefined)).toBe('Body required')
    expect(validateCreate({...ok, date: '12/06/2026'})).toBe('date must be YYYY-MM-DD')
    expect(validateCreate({...ok, serviceTimeId: 'x'})).toBe('serviceTimeId must be an id or null')
    expect(validateCreate({...ok, serviceTimeId: null})).toBe('a one-off service needs a serviceLabel')
    expect(validateCreate({...ok, songTitle: 3})).toBe('songTitle must be a string or null')
    expect(validateCreate({...ok, type: undefined})).toBe('type required')
    expect(validateCreate({...ok, type: 'choir'})).toBe('invalid type')
  })
})

describe('specials deriveStatusFromDate', () => {
  it('will perform in the future; a past date keeps its status or needs review', () => {
    expect(deriveStatusFromDate('2026-12-10', undefined, '2026-12-03')).toBe('will_perform')
    expect(deriveStatusFromDate('2026-12-01', undefined, '2026-12-03')).toBe('needs_review')
    expect(deriveStatusFromDate('2026-12-03', 'performed', '2026-12-03')).toBe('performed')
  })
})

describe('specials parseList', () => {
  it('splits a comma list and keeps repeated string values', () => {
    expect(parseList('a,,b')).toEqual(['a', 'b'])
    expect(parseList(['a', 1, 'b'])).toEqual(['a', 'b'])
    expect(parseList(undefined)).toEqual([])
  })
})

describe('specials sheetMusicFileName', () => {
  it('keeps the extension and makes the stem safe', () => {
    expect(sheetMusicFileName(7, 'Amazing Grace (alto).pdf', 1000)).toBe('7-1000-Amazing_Grace_alto_.pdf')
    expect(sheetMusicFileName(7, '../x', 1000)).toBe('7-1000-x')
  })
})
