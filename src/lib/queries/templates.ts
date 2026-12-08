import {fetchTemplate, fetchTemplates} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Templates query (docs/conventions/data-loading.md). Lists live under
// queryKeys.templates(), one template under queryKeys.template(id).

export const templatesQueries = {
  /** Every template, optionally searched. An empty search is no search, so the pickers share one entry. */
  list: (search?: string) =>
    queryOptions({
      queryKey: queryKeys.templates(search || undefined),
      queryFn: () => fetchTemplates({search: search || undefined}),
    }),

  /** One template. The id may be a route param string or a number; both share one cache entry. */
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.template(id),
      queryFn: () => fetchTemplate(Number(id)),
    }),
}
