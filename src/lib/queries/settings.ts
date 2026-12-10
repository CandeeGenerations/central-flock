import {
  type AuthorizeParams,
  fetchAvailableCalendars,
  fetchBotActivity,
  fetchBots,
  fetchConnections,
  fetchConsentRequest,
  fetchSettings,
} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {infiniteQueryOptions, queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Settings query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options (staleTime, retry) there.

export const settingsQueries = {
  /** Every app setting as a key → value map. */
  all: () =>
    queryOptions({
      queryKey: queryKeys.settings,
      queryFn: fetchSettings,
    }),

  /** The Apple Calendar calendars the Church Calendars card can choose from. */
  availableCalendars: () =>
    queryOptions({
      queryKey: queryKeys.availableCalendars,
      queryFn: fetchAvailableCalendars,
    }),

  /** Saved sign-ins to outside services (Settings → Connections). */
  connections: () =>
    queryOptions({
      queryKey: queryKeys.connections,
      queryFn: fetchConnections,
    }),

  /** Bots signed in through MCP (Settings → the Shepherd's Assistant). */
  bots: () =>
    queryOptions({
      queryKey: queryKeys.bots,
      queryFn: fetchBots,
    }),

  /** One Bot's activity list, newest first, a page at a time. */
  botActivity: (botId: string) =>
    infiniteQueryOptions({
      queryKey: queryKeys.botActivity(botId),
      queryFn: ({pageParam}) => fetchBotActivity(botId, pageParam),
      initialPageParam: undefined as number | undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    }),

  /** What the consent page shows for a Bot's sign-in request (/oauth/authorize). */
  consentRequest: (params: AuthorizeParams) =>
    queryOptions({
      queryKey: queryKeys.consentRequest(params),
      queryFn: () => fetchConsentRequest(params),
    }),
}
