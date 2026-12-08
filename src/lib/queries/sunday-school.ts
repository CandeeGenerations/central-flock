import {queryKeys} from '@/lib/query-keys'
import {fetchSundaySchoolRoll, fetchSundaySchoolRolls, sundaySchoolRollKeys} from '@/lib/sunday-school-roll-api'
import {
  type SsMetric,
  fetchDepartments,
  fetchGrid,
  fetchSsSeries,
  fetchSsSummary,
  fetchYears,
} from '@/lib/sunday-school-stats-api'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Sunday School query (docs/conventions/data-loading.md). Spread it
// into useQuery and add screen-specific options there. Stats keys come from queryKeys; Roll keys
// stay in sundaySchoolRollKeys, all under sundaySchoolRollKeys.all, which every Roll save
// invalidates.

export const sundaySchoolStatsQueries = {
  /** Departments; `includeInactive` adds retired ones. */
  departments: (includeInactive: boolean) =>
    queryOptions({
      queryKey: queryKeys.sundaySchoolDepartments(includeInactive),
      queryFn: () => fetchDepartments(includeInactive),
    }),

  /** Years with data, plus this year and next. */
  years: () =>
    queryOptions({
      queryKey: queryKeys.sundaySchoolYears,
      queryFn: fetchYears,
    }),

  /** The quarter's week-by-department entry grid. */
  grid: (year: number, quarter: number) =>
    queryOptions({
      queryKey: queryKeys.sundaySchoolGrid(year, quarter),
      queryFn: () => fetchGrid(year, quarter),
    }),

  /** One chart series. `departmentId` is an id or 'all'. */
  series: (metric: SsMetric, departmentId: string, from?: string, to?: string) =>
    queryOptions({
      queryKey: queryKeys.sundaySchoolSeries(metric, departmentId, from, to),
      queryFn: () => fetchSsSeries({metric, departmentId, from, to}),
    }),

  summary: (departmentId: string) =>
    queryOptions({
      queryKey: queryKeys.sundaySchoolSummary(departmentId),
      queryFn: () => fetchSsSummary(departmentId),
    }),
}

export const sundaySchoolRollQueries = {
  /** Every roll, for the list page and the command palette. */
  list: () =>
    queryOptions({
      queryKey: sundaySchoolRollKeys.list,
      queryFn: fetchSundaySchoolRolls,
    }),

  /** One roll with its sheets. The id may be a route param string or a number. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: sundaySchoolRollKeys.detail(id),
      queryFn: () => fetchSundaySchoolRoll(Number(id)),
    }),
}
