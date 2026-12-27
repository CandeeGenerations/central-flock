import {
  type FaMetric,
  fetchCampaign,
  fetchCampaigns,
  fetchEffortBoard,
  fetchFaSeries,
  fetchFaSummary,
  fetchHouseholdBoard,
  fetchHouseholds,
  fetchNonReporters,
} from '@/lib/fill-america-api'
import {queryKeys} from '@/lib/query-keys'
import type {QueryClient} from '@tanstack/react-query'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Fill America query (docs/conventions/data-loading.md). Spread it
// into useQuery and add screen-specific options there. The keys have no single prefix, so a write
// refreshes what it changes with invalidateFillAmericaTotals below.

const LEADERBOARD_LIMIT = 10

export const fillAmericaQueries = {
  /** Households; `includeInactive` adds retired ones. */
  households: (includeInactive: boolean) =>
    queryOptions({
      queryKey: queryKeys.fillAmericaHouseholds(includeInactive),
      queryFn: () => fetchHouseholds(includeInactive),
    }),

  /** Every campaign with its totals, newest first (list page, seasonal comparison, palette). */
  campaigns: () =>
    queryOptions({
      queryKey: queryKeys.fillAmericaCampaigns,
      queryFn: fetchCampaigns,
    }),

  /** One campaign with its roster and weeks. The id may be a route param string or a number. */
  campaign: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.fillAmericaCampaign(id),
      queryFn: () => fetchCampaign(id),
    }),

  /** The households that haven't reported for one week, with the contacts who'd be texted. */
  nonReporters: (campaignId: number, weekNo: number) =>
    queryOptions({
      queryKey: queryKeys.fillAmericaNonReporters(campaignId, weekNo),
      queryFn: () => fetchNonReporters(campaignId, weekNo),
    }),

  /** One dashboard series. `householdId` and `season` are an id/season or 'all'. */
  series: (metric: FaMetric, householdId: string, season: string, from?: string, to?: string) =>
    queryOptions({
      queryKey: queryKeys.fillAmericaSeries(metric, householdId, season, from, to),
      queryFn: () => fetchFaSeries({metric, householdId, season, from, to}),
    }),

  summary: (householdId: string) =>
    queryOptions({
      queryKey: queryKeys.fillAmericaSummary(householdId),
      queryFn: () => fetchFaSummary(householdId),
    }),

  /** Most tracts per household across the filter. */
  householdBoard: (season: string, from?: string, to?: string) =>
    queryOptions({
      queryKey: queryKeys.fillAmericaLeaderboard('household', season, from, to),
      queryFn: () => fetchHouseholdBoard({season, from, to, limit: LEADERBOARD_LIMIT}),
    }),

  /** The biggest single campaigns any one household has put together. */
  effortBoard: (season: string, from?: string, to?: string) =>
    queryOptions({
      queryKey: queryKeys.fillAmericaLeaderboard('effort', season, from, to),
      queryFn: () => fetchEffortBoard({season, from, to, limit: LEADERBOARD_LIMIT}),
    }),
}

/**
 * Everything derived from campaign numbers: the list, every campaign, and the dashboard's series,
 * summary tiles and leaderboards. Call after any write to a campaign, its roster or a household.
 */
export function invalidateFillAmericaTotals(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({queryKey: queryKeys.fillAmericaCampaigns}),
    qc.invalidateQueries({queryKey: queryKeys.fillAmericaCampaign()}),
    qc.invalidateQueries({queryKey: queryKeys.fillAmericaNonReporters()}),
    qc.invalidateQueries({queryKey: queryKeys.fillAmericaSeries()}),
    qc.invalidateQueries({queryKey: queryKeys.fillAmericaSummary()}),
    qc.invalidateQueries({queryKey: queryKeys.fillAmericaLeaderboard()}),
  ])
}
