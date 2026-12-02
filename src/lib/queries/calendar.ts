import {
  fetchCalendarEvents,
  fetchCalendarPrintDefaultSchedule,
  fetchCalendarPrintHistory,
  fetchCalendarPrintPage,
  fetchYearCopyPreview,
} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Calendar and Calendar Print query (docs/conventions/data-loading.md).
// Synced events sit under queryKeys.calendarEvents(); invalidate that after a sync. Print reads are
// invalidated together by invalidateCalendarPrint (src/components/calendar-print/history-controls.tsx).

export const calendarQueries = {
  /** Synced events for the next `days` days, with the calendar names and last sync time. */
  events: (days: number) =>
    queryOptions({
      queryKey: queryKeys.calendarEvents(days),
      queryFn: () => fetchCalendarEvents(days),
    }),

  printPage: (year: number, month: number) =>
    queryOptions({
      queryKey: queryKeys.calendarPrintPage(year, month),
      queryFn: () => fetchCalendarPrintPage(year, month),
    }),

  printDefaultSchedule: () =>
    queryOptions({
      queryKey: queryKeys.calendarPrintDefaultSchedule,
      queryFn: fetchCalendarPrintDefaultSchedule,
    }),

  printHistory: () =>
    queryOptions({
      queryKey: queryKeys.calendarPrintHistory,
      queryFn: fetchCalendarPrintHistory,
    }),

  printYearCopyPreview: (fromYear: number, toYear: number) =>
    queryOptions({
      queryKey: queryKeys.calendarPrintYearCopyPreview(fromYear, toYear),
      queryFn: () => fetchYearCopyPreview(fromYear, toYear),
    }),
}
