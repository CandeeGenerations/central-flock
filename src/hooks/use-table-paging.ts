import {type PageSize} from '@/components/ui/pagination'
import {usePersistedState} from '@/hooks/use-persisted-state'

/** Size picker choices for a list paged in the browser. */
export const PAGE_SIZE_OPTIONS: PageSize[] = [10, 25, 50, 100, 'all']
/** Size picker choices for a list the server pages: its routes cap pageSize at 100. */
export const SERVER_PAGE_SIZE_OPTIONS: PageSize[] = [10, 25, 50, 100]

/**
 * A DataTable's page and page size, both remembered in this browser under `${key}.page` and `${key}.size`.
 * Spread `paging` into DataTable's `paging` prop and add the noun (and `total` for a server-paged list).
 * See docs/conventions/tables.md.
 */
export function useTablePaging(key: string, defaultSize: number, options: PageSize[] = PAGE_SIZE_OPTIONS) {
  const [page, setPage] = usePersistedState(`${key}.page`, 1)
  const [size, setSize] = usePersistedState<PageSize>(`${key}.size`, defaultSize)
  return {
    page,
    setPage,
    size,
    /** The size as a number, for a server query or slicing (only a browser-paged list can pick 'all'). */
    pageSize: size === 'all' ? Number.MAX_SAFE_INTEGER : size,
    paging: {
      page,
      onPageChange: setPage,
      pageSize: size,
      sizeOptions: options,
      onPageSizeChange: (next: PageSize) => {
        setSize(next)
        setPage(1)
      },
    },
  }
}

/** The `paging` that useTablePaging returns, for a component that is handed it. */
export type TablePaging = ReturnType<typeof useTablePaging>['paging']
