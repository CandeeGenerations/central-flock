import {
  fetchPrayerSheetEdition,
  fetchPrayerSheetEditionYears,
  fetchPrayerSheetEditions,
  fetchPrayerSheetMinistryItems,
  fetchPrayerSheetSettings,
} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Prayer Sheet query (docs/conventions/data-loading.md). Every
// editions page and the palette's index sit under queryKeys.prayerSheetEditionsAll; invalidate it,
// queryKeys.prayerSheetEditionYears and the edition after an edition changes.

export interface PrayerSheetEditionsParams {
  page?: number
  /** Rows per page (default 25, at most 100). */
  pageSize?: number
  year?: number
  search?: string
}

export const prayerSheetQueries = {
  /** One page of edition summaries, optionally for one year or a search. */
  editions: ({page, pageSize, year, search}: PrayerSheetEditionsParams = {}) =>
    queryOptions({
      queryKey: queryKeys.prayerSheetEditions(page, year, search, pageSize),
      queryFn: () => fetchPrayerSheetEditions({page, pageSize, year, search}),
    }),

  editionYears: () =>
    queryOptions({
      queryKey: queryKeys.prayerSheetEditionYears,
      queryFn: fetchPrayerSheetEditionYears,
    }),

  /** One edition. The id may be a route param string or a number. */
  edition: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.prayerSheetEdition(id),
      queryFn: () => fetchPrayerSheetEdition(Number(id)),
    }),

  settings: () =>
    queryOptions({
      queryKey: queryKeys.prayerSheetSettings,
      queryFn: fetchPrayerSheetSettings,
    }),

  ministryItems: () =>
    queryOptions({
      queryKey: queryKeys.prayerSheetMinistryItems,
      queryFn: fetchPrayerSheetMinistryItems,
    }),
}
