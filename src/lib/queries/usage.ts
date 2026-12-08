import {queryKeys} from '@/lib/query-keys'
import {fetchRecents, fetchSectionScores} from '@/lib/usage-api'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per usage (frecency) query (docs/conventions/data-loading.md). Every
// key starts with queryKeys.usage.

export const usageQueries = {
  /** Frecent entities: the home page's Recent strip and the command palette's Recent group. */
  recents: () =>
    queryOptions({
      queryKey: queryKeys.usageRecents,
      queryFn: fetchRecents,
    }),

  /** Frecency score per section path, which reorders the palette's Navigation group. */
  sections: () =>
    queryOptions({
      queryKey: queryKeys.usageSections,
      queryFn: fetchSectionScores,
    }),
}
