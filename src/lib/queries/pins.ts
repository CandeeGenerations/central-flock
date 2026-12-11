import {fetchPins} from '@/lib/pins-api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// The Pins query (docs/conventions/data-loading.md): read by Home's grid, the top bar's pin toggle and
// the Cmd+K "Pin this page" command.
export const pinQueries = {
  all: () =>
    queryOptions({
      queryKey: queryKeys.pins,
      queryFn: fetchPins,
    }),
}
