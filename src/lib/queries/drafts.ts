import {fetchDraft, fetchDrafts} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Drafts query (docs/conventions/data-loading.md). Lists live under
// queryKeys.drafts(), one draft under queryKeys.draft(id).

export const draftsQueries = {
  /** Every draft, optionally searched. An empty search is no search. */
  list: (search?: string) =>
    queryOptions({
      queryKey: queryKeys.drafts(search || undefined),
      queryFn: () => fetchDrafts({search: search || undefined}),
    }),

  /** One draft. The id may be a search param string or a number; both share one cache entry. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.draft(id),
      queryFn: () => fetchDraft(Number(id)),
    }),
}
