import {queryKeys} from '@/lib/query-keys'
import {type SpecialsListFilter, fetchAllHymns, fetchHymn, specialsApi} from '@/lib/specials-api'
import {infiniteQueryOptions, queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Specials query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options there. Every Specials key starts with
// queryKeys.specials, so invalidating that refreshes lists, details, the person card, repeat
// warnings and the command palette's index.

export type RepeatWarningsInput = Parameters<typeof specialsApi.repeatWarnings>[0]

export const specialsQueries = {
  /** Any filtered list of specials. `list()` is the unfiltered list (song picker, command palette). */
  list: (filter: SpecialsListFilter = {}) =>
    queryOptions({
      queryKey: queryKeys.specialsList(filter),
      queryFn: () => specialsApi.list(filter),
    }),

  /** One special. The id may be a route param string or a number; both share one cache entry. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.special(id),
      queryFn: () => specialsApi.get(Number(id)),
    }),

  byPerson: (personId: number | string) =>
    queryOptions({
      queryKey: queryKeys.specialsByPerson(personId),
      queryFn: () => specialsApi.byPerson(Number(personId)),
    }),

  repeatWarnings: (input: RepeatWarningsInput) =>
    queryOptions({
      queryKey: queryKeys.specialRepeatWarnings(input),
      queryFn: () => specialsApi.repeatWarnings(input),
    }),

  /** The Special Music History, a page at a time (the shared History slide-over). */
  history: () =>
    infiniteQueryOptions({
      queryKey: queryKeys.specialMusicHistory,
      queryFn: ({pageParam}) => specialsApi.history(pageParam),
      initialPageParam: undefined as number | undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    }),

  /** Every hymn, for the song picker. */
  allHymns: () =>
    queryOptions({
      queryKey: queryKeys.hymnsAll,
      queryFn: fetchAllHymns,
    }),

  hymn: (hymnId: number | string) =>
    queryOptions({
      queryKey: queryKeys.hymnById(hymnId),
      queryFn: () => fetchHymn(Number(hymnId)),
    }),
}
