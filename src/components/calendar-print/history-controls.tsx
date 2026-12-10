// Undo / Redo / History for Calendar Print — one linear timeline for every year, like a
// document's history (CONTEXT.md → History, docs/adr/0041), on the shared History control.
import {HistoryControls} from '@/components/history/history-controls'
import {redoCalendarPrint, restoreCalendarPrint, undoCalendarPrint} from '@/lib/api'
import {calendarQueries} from '@/lib/queries/calendar'
import {queryKeys} from '@/lib/query-keys'
import {type QueryClient, useQueryClient} from '@tanstack/react-query'

// Every Calendar Print query may be stale after a Change made through History.
export function invalidateCalendarPrint(queryClient: QueryClient) {
  queryClient.invalidateQueries({queryKey: queryKeys.calendarPrintPage()})
  queryClient.invalidateQueries({queryKey: queryKeys.calendarPrintDefaultSchedule})
  queryClient.invalidateQueries({queryKey: queryKeys.calendarPrintHistory})
  queryClient.invalidateQueries({queryKey: queryKeys.calendarPrintYearCopyPreview()})
}

export function CalendarPrintHistoryControls() {
  const queryClient = useQueryClient()
  return (
    <HistoryControls
      query={calendarQueries.printHistory()}
      actions={{
        undo: undoCalendarPrint,
        redo: redoCalendarPrint,
        restore: restoreCalendarPrint,
        onChanged: () => invalidateCalendarPrint(queryClient),
      }}
      title="Calendar History"
      hotkeyName="calendar change"
      description="Every change to the printed calendar, newest first. Restore to here rolls back everything after it — and can itself be undone."
    />
  )
}
