import {queryKeys} from '@/lib/query-keys'
import {getQuoteContext, getSermon, listSermonSeries, listSermons} from '@/lib/sermons-api'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Sermons query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options there. Every key starts with queryKeys.sermons, so
// invalidating it still refreshes every list, detail, series list and quote context.

export type SermonListParams = NonNullable<Parameters<typeof listSermons>[0]>

export const sermonsQueries = {
  /** A searched, paged page of sermons. */
  list: (params: SermonListParams = {}) =>
    queryOptions({
      queryKey: [...queryKeys.sermons, 'list', params] as const,
      queryFn: () => listSermons(params),
    }),

  /** The distinct series names already used, for the series picker. */
  series: () =>
    queryOptions({
      queryKey: queryKeys.sermonSeries,
      queryFn: listSermonSeries,
    }),

  /** One sermon with its quotes and reflections. The id may be a route param string or a number. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.sermon(id),
      queryFn: () => getSermon(Number(id)),
    }),

  /** The transcript around one social quote. */
  quoteContext: (sermonId: number | string, quoteId: number | string) =>
    queryOptions({
      queryKey: [...queryKeys.sermons, 'quote-context', String(sermonId), String(quoteId)] as const,
      queryFn: () => getQuoteContext(Number(sermonId), Number(quoteId)),
    }),
}
