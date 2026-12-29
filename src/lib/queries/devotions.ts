import {
  checkDevotionSwap,
  devotionHistoryApi,
  fetchBackfillCandidates,
  fetchChainAudit,
  fetchChainRepairPlan,
  fetchDevotion,
  fetchDevotionAudit,
  fetchDevotionMonths,
  fetchDevotionStats,
  fetchDevotions,
  fetchDevotionsByNumbers,
  fetchDuplicateScriptures,
  fetchNextDevotionNumber,
  fetchPool,
  fetchScanDraft,
  fetchScanDrafts,
  fetchScriptureLookup,
  fetchTylerPrevious,
} from '@/lib/devotion-api'
import {queryKeys} from '@/lib/query-keys'
import {infiniteQueryOptions, queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Devotions query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options there: useQuery({...devotionsQueries.detail(id), enabled}).
// Keys come from queryKeys and keep the values the screens used before, so the existing
// invalidations (queryKeys.devotions, queryKeys.passagesPool(), queryKeys.scriptureLookup()...)
// still reach them.

const LIST_PAGE_SIZE = 50
const SWAP_PICKER_SIZE = 20

/** The Devotions table's filters, as the list page holds them. */
export interface DevotionListFilters {
  search: string
  types: string[]
  status: string
  pipeline: string[]
  /** 'all', 'flagged' or 'audit' (devotions with chain issues). */
  flagged: string
  months: string[]
  page: number
  /** Rows per page (default 50; the server caps it). */
  pageSize?: number
  sort: 'date' | 'number'
  sortDir: 'asc' | 'desc'
}

export type PassagePoolFilter = 'all' | 'available' | 'used'

export const devotionsQueries = {
  /** The Devotion History, a page at a time (the shared History slide-over). */
  history: () =>
    infiniteQueryOptions({
      queryKey: queryKeys.devotionHistory,
      queryFn: ({pageParam}) => devotionHistoryApi.history(pageParam),
      initialPageParam: undefined as number | undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    }),

  /** One page of the Devotions table. */
  list: (f: DevotionListFilters) =>
    queryOptions({
      queryKey: [
        ...queryKeys.devotions,
        f.search,
        f.types.join(','),
        f.status,
        f.pipeline.join(','),
        f.flagged,
        f.months.join(','),
        f.page,
        f.pageSize ?? LIST_PAGE_SIZE,
        f.sort,
        f.sortDir,
      ] as const,
      queryFn: () =>
        fetchDevotions({
          search: f.search || undefined,
          devotionType: f.types.length > 0 ? f.types.join(',') : undefined,
          status: f.status === 'all' ? undefined : f.status,
          pipelineMissing: f.pipeline.length > 0 ? f.pipeline.join(',') : undefined,
          flagged: f.flagged === 'flagged' ? 'true' : undefined,
          chainIssues: f.flagged === 'audit' ? 'true' : undefined,
          months: f.months.length > 0 ? f.months.join(',') : undefined,
          page: f.page,
          limit: f.pageSize ?? LIST_PAGE_SIZE,
          sort: f.sort,
          sortDir: f.sortDir,
        }),
    }),

  /** The swap dialog's search, newest number first. */
  swapPicker: (search: string) =>
    queryOptions({
      queryKey: [...queryKeys.devotions, 'swap-picker', search] as const,
      queryFn: () =>
        fetchDevotions({search: search || undefined, limit: SWAP_PICKER_SIZE, sort: 'number', sortDir: 'desc'}),
    }),

  swapCheck: (id: number, targetId: number) =>
    queryOptions({
      queryKey: queryKeys.devotionSwapCheck(id, targetId),
      queryFn: () => checkDevotionSwap(id, targetId),
    }),

  /** One devotion. The id may be a route param string or a number; both share one cache entry. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.devotion(id),
      queryFn: () => fetchDevotion(Number(id)),
    }),

  nextNumber: () =>
    queryOptions({
      queryKey: queryKeys.devotionNextNumber,
      queryFn: fetchNextDevotionNumber,
    }),

  /** Months (YYYY-MM) that have devotions, for the list's month filter. */
  months: () =>
    queryOptions({
      queryKey: queryKeys.devotionMonths,
      queryFn: fetchDevotionMonths,
    }),

  stats: () =>
    queryOptions({
      queryKey: queryKeys.devotionStats,
      queryFn: fetchDevotionStats,
    }),

  /** The full audit. The stats page reads its issue count from the same entry. */
  audit: () =>
    queryOptions({
      queryKey: queryKeys.devotionAudit,
      queryFn: fetchDevotionAudit,
    }),

  /** The chain fixes the audit calls for (the Audit page's Fix chains dialog). */
  chainRepairs: () =>
    queryOptions({
      queryKey: queryKeys.devotionChainRepairs,
      queryFn: fetchChainRepairPlan,
    }),

  /** The audit's missing numbers, with what later revisits say about each (the Backfill page). */
  backfill: () =>
    queryOptions({
      queryKey: queryKeys.devotionBackfill,
      queryFn: fetchBackfillCandidates,
    }),

  /** The devotions a revisit's chain references, by number. */
  chain: (numbers: number[]) =>
    queryOptions({
      queryKey: queryKeys.devotionChain(numbers),
      queryFn: () => fetchDevotionsByNumbers(numbers),
    }),

  chainAudit: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.devotionChainAudit(id),
      queryFn: () => fetchChainAudit(Number(id)),
    }),

  /** Devotions that used a scripture reference; revisits are left out unless asked for. */
  scriptureLookup: (search: string, includeRevisits = false) =>
    queryOptions({
      queryKey: queryKeys.scriptureLookup(search, includeRevisits),
      queryFn: () => fetchScriptureLookup(search, includeRevisits),
    }),

  /** References used by more than one devotion. The stats page counts the same entry. */
  scriptureDuplicates: () =>
    queryOptions({
      queryKey: queryKeys.scriptureDuplicates,
      queryFn: fetchDuplicateScriptures,
    }),

  /** The passage pool: 'available' (unused) is also what the passage pickers list. */
  passagesPool: (filter: PassagePoolFilter = 'all') =>
    queryOptions({
      queryKey: queryKeys.passagesPool(filter),
      queryFn: () => fetchPool({used: filter === 'available' ? 'false' : filter === 'used' ? 'true' : undefined}),
    }),

  scanDrafts: () =>
    queryOptions({
      queryKey: queryKeys.scanDrafts,
      queryFn: fetchScanDrafts,
    }),

  scanDraft: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.scanDraft(id),
      queryFn: () => fetchScanDraft(Number(id)),
    }),

  /** Tyler's past devotions, for re-using one on a scanned sheet. */
  tylerPrevious: () =>
    queryOptions({
      queryKey: queryKeys.tylerPrevious,
      queryFn: fetchTylerPrevious,
    }),
}
