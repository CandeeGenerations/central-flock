// Undo / Redo / History for devotions: one linear timeline for every devotion, opened from the
// Devotions list and each devotion's page (plans/central-flock-mcp.md decision 37), on the shared
// History control.
import {HistoryControls} from '@/components/history/history-controls'
import {devotionHistoryApi} from '@/lib/devotion-api'
import {devotionsQueries} from '@/lib/queries/devotions'
import {type QueryClient, useQueryClient} from '@tanstack/react-query'

// A Change can touch any devotion, so every devotion read (list, detail, audit, chains, stats) may be stale.
export function invalidateDevotions(queryClient: QueryClient) {
  queryClient.invalidateQueries({
    predicate: (q) => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('devotion'),
  })
}

export function DevotionHistoryControls() {
  const queryClient = useQueryClient()
  return (
    <HistoryControls
      query={devotionsQueries.history()}
      actions={{
        undo: devotionHistoryApi.undo,
        redo: devotionHistoryApi.redo,
        restore: devotionHistoryApi.restore,
        onChanged: () => invalidateDevotions(queryClient),
      }}
      title="Devotion History"
      hotkeyName="devotion change"
      description="Every change to the devotions, from any page, an import or a Bot, newest first. Restore to here rolls back everything after it, and can itself be undone."
    />
  )
}
