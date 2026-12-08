import {describe, expect, it} from 'vitest'

import {lookupScriptureMatches, mostUsedScriptures} from './devotion-stats.js'

type Row = Parameters<typeof lookupScriptureMatches>[0][number]

function devotion(id: number, bibleReference: string | null, extra: Partial<Row> = {}): Row {
  return {
    id,
    number: id * 10,
    date: '2024-01-01',
    devotionType: 'original',
    guestSpeaker: null,
    bibleReference,
    referencedDevotions: null,
    ...extra,
  } as Row
}

describe('mostUsedScriptures', () => {
  it('counts verse keys used more than once, filters by text and limits', () => {
    const rows = [devotion(1, 'John 3:16'), devotion(2, 'John 3:16'), devotion(3, 'Romans 8:28'), devotion(4, null)]
    const all = mostUsedScriptures(rows, undefined, '50')
    expect(all).toHaveLength(1)
    expect(all[0].count).toBe(2)
    expect(mostUsedScriptures(rows, 'romans', '50')).toEqual([])
    expect(mostUsedScriptures(rows, undefined, '0')).toEqual([])
  })
})

describe('lookupScriptureMatches', () => {
  it('groups by matching verse and gives each entry its root original', () => {
    const rows = [
      devotion(1, 'John 3:16'),
      devotion(2, 'John 3:16', {devotionType: 'revisit', referencedDevotions: '[10]'}),
      devotion(3, 'Romans 8:28'),
    ]
    const groups = lookupScriptureMatches(rows, 'John 3:16')
    expect(groups).toHaveLength(1)
    expect(groups[0].count).toBe(2)
    expect(groups[0].devotions.map((d) => d.originalNumber)).toEqual([10, 10])
  })

  it('falls back to a text match', () => {
    const groups = lookupScriptureMatches([devotion(1, 'Psalm 23 (selected)')], 'selected')
    expect(groups).toEqual([expect.objectContaining({reference: 'Psalm 23 (selected)', count: 1})])
  })
})
