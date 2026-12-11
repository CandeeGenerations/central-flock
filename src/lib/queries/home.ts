import {fetchHome, fetchStats, fetchStatsOverTime, fetchWeekAhead} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Home and Dashboard query (docs/conventions/data-loading.md). Spread
// it into useQuery and add screen-specific options there. Recents and section frecency live in
// usageQueries (./usage.ts).

export const homeQueries = {
  /** The home page: the Needs Attention feeds (the Week Ahead has its own query). */
  home: () =>
    queryOptions({
      queryKey: queryKeys.home,
      queryFn: fetchHome,
    }),

  /** The Week Ahead: seven days from `start` (a local 'YYYY-MM-DD'). */
  weekAhead: (start: string) =>
    queryOptions({
      queryKey: queryKeys.weekAheadFrom(start),
      queryFn: () => fetchWeekAhead(start),
    }),

  /** Messaging totals for the dashboard. */
  stats: () =>
    queryOptions({
      queryKey: queryKeys.stats,
      queryFn: fetchStats,
    }),

  /** The dashboard's messages-over-time chart for a date range. */
  statsOverTime: (from?: string, to?: string) =>
    queryOptions({
      queryKey: queryKeys.statsOverTimeRange(from, to),
      queryFn: () => fetchStatsOverTime({from, to}),
    }),
}
