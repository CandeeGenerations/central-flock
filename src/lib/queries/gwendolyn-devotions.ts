import {fetchGwendolynDevotional, fetchGwendolynDevotionals} from '@/lib/gwendolyn-devotion-api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Gwendolyn devotions query (docs/conventions/data-loading.md).
// List keys start with queryKeys.gwendolynDevotions(), so invalidating that refreshes every page.

export interface GwendolynListParams {
  search: string
  /** A status, or 'all'. */
  status: string
  page: number
  size: number | 'all'
}

export const gwendolynDevotionsQueries = {
  /** One page of the list, newest first. */
  list: ({search, status, page, size}: GwendolynListParams) =>
    queryOptions({
      queryKey: queryKeys.gwendolynDevotions(search, status, page, size),
      queryFn: () =>
        fetchGwendolynDevotionals({
          search: search || undefined,
          status: status !== 'all' ? status : undefined,
          page,
          limit: size,
          sort: 'date',
          sortDir: 'desc',
        }),
    }),

  /** One devotional. The id may be a route param string or a number; both share one cache entry. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.gwendolynDevotional(id),
      queryFn: () => fetchGwendolynDevotional(Number(id)),
    }),
}
