import {
  type Metric,
  fetchAttendanceConfig,
  fetchRecordHistory,
  fetchRecorders,
  fetchRecords,
  fetchSeries,
  fetchServiceTimes,
  fetchSummary,
} from '@/lib/attendance-api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Attendance query (docs/conventions/data-loading.md). Spread it into
// useQuery and add screen-specific options there. Attendance owns Service Times, which the music
// schedule screens read too. After a record changes, invalidate queryKeys.attendanceRecords(),
// attendanceSeries(), attendanceSummary() and attendanceRecordHistory().

const RECORDS_LIMIT = 1000

export const attendanceQueries = {
  /** Service Times; `includeInactive` adds retired ones (they still label history). */
  serviceTimes: (includeInactive: boolean) =>
    queryOptions({
      queryKey: queryKeys.serviceTimes(includeInactive),
      queryFn: () => fetchServiceTimes(includeInactive),
    }),

  /** Service records for one service time (null: every one) in a date range. */
  records: (serviceTimeId: number | null, from?: string, to?: string) =>
    queryOptions({
      queryKey: queryKeys.attendanceRecords(serviceTimeId, from, to),
      queryFn: () => fetchRecords({serviceTimeId, from, to, limit: RECORDS_LIMIT}),
    }),

  /** One chart series. `serviceTimeId` is an id or 'all'. */
  series: (metric: Metric, serviceTimeId: string, from?: string, to?: string) =>
    queryOptions({
      queryKey: queryKeys.attendanceSeries(metric, serviceTimeId, from, to),
      queryFn: () => fetchSeries({metric, serviceTimeId, from, to}),
    }),

  /** Month and year totals for the summary tiles. */
  summary: (serviceTimeId: string) =>
    queryOptions({
      queryKey: queryKeys.attendanceSummary(serviceTimeId),
      queryFn: () => fetchSummary(serviceTimeId),
    }),

  /** Every tally and correction behind one record. */
  recordHistory: (recordId: number | string) =>
    queryOptions({
      queryKey: queryKeys.attendanceRecordHistory(recordId),
      queryFn: () => fetchRecordHistory(Number(recordId)),
    }),

  recorders: () =>
    queryOptions({
      queryKey: queryKeys.attendanceRecorders,
      queryFn: fetchRecorders,
    }),

  config: () =>
    queryOptions({
      queryKey: queryKeys.attendanceConfig,
      queryFn: fetchAttendanceConfig,
    }),
}
