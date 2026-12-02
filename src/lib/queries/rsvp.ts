import {queryKeys} from '@/lib/query-keys'
import {
  fetchRsvpCalendarEvents,
  fetchRsvpList,
  fetchRsvpListContext,
  fetchRsvpLists,
  fetchRsvpNonEntries,
} from '@/lib/rsvp-api'
import {infiniteQueryOptions, queryOptions} from '@tanstack/react-query'

// One queryOptions factory per RSVP query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options there. Lists live under queryKeys.rsvpLists(), one list
// under queryKeys.rsvpList(id); invalidate those after a change.

const NON_ENTRIES_PAGE_SIZE = 30
const CALENDAR_EVENTS_DAYS = 180

export const rsvpQueries = {
  /** RSVP list summaries; `includeArchived` adds past lists. */
  lists: (includeArchived: boolean) =>
    queryOptions({
      queryKey: queryKeys.rsvpLists(includeArchived),
      queryFn: () => fetchRsvpLists(includeArchived),
    }),

  /** One list with its entries. The id may be a route param string or a number. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.rsvpList(id),
      queryFn: () => fetchRsvpList(Number(id)),
    }),

  /** The list's name, event and link details for the message composer. */
  context: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.rsvpListContext(id),
      queryFn: () => fetchRsvpListContext(Number(id)),
    }),

  /** Upcoming calendar events a list can be linked to. */
  calendarEvents: () =>
    queryOptions({
      queryKey: queryKeys.rsvpCalendarEvents,
      queryFn: () => fetchRsvpCalendarEvents(CALENDAR_EVENTS_DAYS),
    }),

  /** People not on the list, for the Add People picker, 30 at a time. */
  nonEntries: (listId: number | string, search?: string) =>
    infiniteQueryOptions({
      queryKey: queryKeys.rsvpNonEntries(listId, search),
      queryFn: ({pageParam}) =>
        fetchRsvpNonEntries(Number(listId), {search, page: pageParam, limit: NON_ENTRIES_PAGE_SIZE}),
      initialPageParam: 1,
      getNextPageParam: (lastPage) => {
        const totalPages = Math.ceil(lastPage.total / lastPage.limit)
        return lastPage.page < totalPages ? lastPage.page + 1 : undefined
      },
    }),
}
