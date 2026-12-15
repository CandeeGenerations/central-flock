import {queryKeys} from '@/lib/query-keys'
import {prayerSheetsProvider} from '@/lib/search/providers/prayer-sheets'
import {describe, expect, it} from 'vitest'

import {prayerSheetQueries} from './prayer-sheet'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('prayerSheetQueries', () => {
  it('give an edition one cache entry whether the id is a number or a route param', () => {
    expect(prayerSheetQueries.edition(10).queryKey).toEqual(prayerSheetQueries.edition('10').queryKey)
    expect(prayerSheetQueries.edition('10').queryKey).toEqual(['prayerSheetEdition', 10])
  })

  it('keep the list page key and normalise missing filters', () => {
    expect(prayerSheetQueries.editions().queryKey).toEqual(['prayerSheetEditions', 1, 0, '', 25])
    expect(prayerSheetQueries.editions({page: 2, year: 2026}).queryKey).toEqual([
      'prayerSheetEditions',
      2,
      2026,
      '',
      25,
    ])
  })

  it('keep every editions page and the palette index under prayerSheetEditionsAll', () => {
    startsWith(
      prayerSheetQueries.editions({page: 3, year: 2025, search: 'x'}).queryKey,
      queryKeys.prayerSheetEditionsAll,
    )
    startsWith(prayerSheetsProvider.queryKey, queryKeys.prayerSheetEditionsAll)
  })
})
