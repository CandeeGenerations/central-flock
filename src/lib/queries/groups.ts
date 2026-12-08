import {fetchGroup, fetchGroups, fetchNonMembers} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {infiniteQueryOptions, queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Groups query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options there.

const NON_MEMBERS_PAGE_SIZE = 30

export const groupsQueries = {
  list: () =>
    queryOptions({
      queryKey: queryKeys.groups,
      queryFn: fetchGroups,
    }),

  /** One group with its members. The id may be a route param string or a number. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.group(id),
      queryFn: () => fetchGroup(Number(id)),
    }),

  /** People not in the group, for the Add Members picker, 30 at a time. */
  nonMembers: (groupId: number | string, search?: string) =>
    infiniteQueryOptions({
      queryKey: queryKeys.nonMembers(groupId, search),
      queryFn: ({pageParam}) =>
        fetchNonMembers(Number(groupId), {search, page: pageParam, limit: NON_MEMBERS_PAGE_SIZE}),
      initialPageParam: 1,
      getNextPageParam: (lastPage) => {
        const totalPages = Math.ceil(lastPage.total / lastPage.limit)
        return lastPage.page < totalPages ? lastPage.page + 1 : undefined
      },
    }),
}
