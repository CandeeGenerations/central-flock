import {queryKeys} from '@/lib/query-keys'
import {type QuoteListParams, getQuote, getSearch, listAuthors, listQuotes, listSearches} from '@/lib/quotes-api'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Quotes query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options there. Lists, authors and research searches live under
// queryKeys.quotes, so invalidating it refreshes all of them; one quote lives under queryKeys.quote.

export type QuoteSearchListParams = NonNullable<Parameters<typeof listSearches>[0]>

export const quotesQueries = {
  /** A filtered, sorted, paged page of the quote corpus. */
  list: (params: QuoteListParams = {}) =>
    queryOptions({
      queryKey: [...queryKeys.quotes, 'list', params] as const,
      queryFn: () => listQuotes(params),
    }),

  authors: () =>
    queryOptions({
      queryKey: [...queryKeys.quotes, 'authors'] as const,
      queryFn: listAuthors,
    }),

  /** One quote. The id may be a route param string or a number; both share one cache entry. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.quote(id),
      queryFn: () => getQuote(Number(id)),
    }),

  /** A page of saved research searches. */
  searches: (params: QuoteSearchListParams = {}) =>
    queryOptions({
      queryKey: [...queryKeys.quoteSearches, 'list', params] as const,
      queryFn: () => listSearches(params),
    }),

  /** One saved research search with its results. The id may be a route param string or a number. */
  search: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.quoteSearch(id),
      queryFn: () => getSearch(Number(id)),
    }),
}
