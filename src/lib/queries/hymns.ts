import {getHymnSearch, listHymnSearches} from '@/lib/hymns-api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Hymns (song service suggestion) query
// (docs/conventions/data-loading.md). Spread it into useQuery and add screen-specific options
// there. Every list key starts with queryKeys.hymnSearches, so invalidating it refreshes the
// searches page, the prep page's recent list and the command palette index.

export type HymnSearchListParams = NonNullable<Parameters<typeof listHymnSearches>[0]>

export const hymnsQueries = {
  /** A page of saved song service suggestions; also the "recent" list on the prep page. */
  searches: (params: HymnSearchListParams = {}) =>
    queryOptions({
      queryKey: [...queryKeys.hymnSearches, 'list', params] as const,
      queryFn: () => listHymnSearches(params),
    }),

  /** One saved suggestion. The id may be a route param string or a number. */
  search: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.hymnSearch(id),
      queryFn: () => getHymnSearch(Number(id)),
    }),
}
