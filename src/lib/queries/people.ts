import {fetchDuplicates, fetchPeople, fetchPerson} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per People query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options there: useQuery({...peopleQueries.detail(id), enabled}).
// Every key starts with queryKeys.people or queryKeys.person, so invalidating those still covers
// every list, search and detail.

export type PeopleListParams = NonNullable<Parameters<typeof fetchPeople>[0]>

export const peopleQueries = {
  /** Any filtered, sorted or paged list of people, including the pickers' searches. */
  list: (params: PeopleListParams = {}) =>
    queryOptions({
      queryKey: [...queryKeys.people, 'list', params] as const,
      queryFn: () => fetchPeople(params),
    }),

  /** One person. The id may be a route param string or a number; both share one cache entry. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.person(id),
      queryFn: () => fetchPerson(Number(id)),
    }),

  duplicates: () =>
    queryOptions({
      queryKey: queryKeys.duplicates,
      queryFn: fetchDuplicates,
    }),
}
