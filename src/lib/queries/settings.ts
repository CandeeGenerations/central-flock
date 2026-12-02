import {fetchAvailableCalendars, fetchConnections, fetchSettings} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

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
}
