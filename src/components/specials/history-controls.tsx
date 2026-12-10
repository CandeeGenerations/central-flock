// Undo / Redo / History for Special Music: one linear timeline for every Special, opened from the
// Specials list and each Special Music Schedule (CONTEXT.md → History, docs/adr/0047), on the shared
// History control.
import {HistoryControls} from '@/components/history/history-controls'
import {specialsQueries} from '@/lib/queries/specials'
import {queryKeys} from '@/lib/query-keys'
import {schedulesKeys} from '@/lib/schedules-api'
import {specialsApi} from '@/lib/specials-api'
import {type QueryClient, useQueryClient} from '@tanstack/react-query'

// A Change can touch any Special, so every Specials read and every schedule's cells may be stale.
export function invalidateSpecialMusic(queryClient: QueryClient) {
  queryClient.invalidateQueries({queryKey: queryKeys.specials})
  queryClient.invalidateQueries({queryKey: schedulesKeys.allCells})
}

export function SpecialMusicHistoryControls() {
  const queryClient = useQueryClient()
  return (
    <HistoryControls
      query={specialsQueries.history()}
      actions={{
        undo: specialsApi.undo,
        redo: specialsApi.redo,
        restore: specialsApi.restore,
        onChanged: () => invalidateSpecialMusic(queryClient),
      }}
      title="Special Music History"
      hotkeyName="special music change"
      description="Every change to the Specials, from any page or a Bot, newest first. Restore to here rolls back everything after it, and can itself be undone."
    />
  )
}
