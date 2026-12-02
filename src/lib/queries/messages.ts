import {fetchMessage, fetchMessages} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Messages query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options there. Lists live under queryKeys.messages(), one
// message under queryKeys.message(id); invalidate those after a change.

export const messagesQueries = {
  /** Every message (sent, scheduled, birthday), optionally searched. An empty search is no search. */
  list: (search?: string) =>
    queryOptions({
      queryKey: queryKeys.messages(search || undefined),
      queryFn: () => fetchMessages({search: search || undefined}),
    }),

  /** One message with its recipients. The id may be a route param string or a number. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.message(id),
      queryFn: () => fetchMessage(Number(id)),
    }),
}
