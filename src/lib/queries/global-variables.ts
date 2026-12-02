import {fetchGlobalVariables} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Global variables query (docs/conventions/data-loading.md). Every
// list lives under queryKeys.globalVariables(); invalidate that after a change.

export const globalVariablesQueries = {
  /** Every global variable, optionally searched. An empty search is no search. */
  list: (search?: string) =>
    queryOptions({
      queryKey: queryKeys.globalVariables(search || undefined),
      queryFn: () => fetchGlobalVariables({search: search || undefined}),
    }),
}
