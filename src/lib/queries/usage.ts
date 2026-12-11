import {queryKeys} from '@/lib/query-keys'
import {fetchPageEntity, fetchRecents, fetchSectionScores} from '@/lib/usage-api'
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

  /** The record the page at a path shows (its name for the top bar), or null for a page without one. */
  pageEntity: (path: string) =>
    queryOptions({
      queryKey: queryKeys.usagePageEntity(path),
      queryFn: () => fetchPageEntity(path),
    }),
}
