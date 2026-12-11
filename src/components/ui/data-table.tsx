import {type PageSize, Pagination, resolvePageSize} from '@/components/ui/pagination'
import {Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {cn} from '@/lib/utils'
import {
  type Cell,
  type ColumnSort,
  type ColumnVisibilityState,
  type PaginationState,
  type Row,
  type RowData,
  type SortingState,
  type Updater,
  columnVisibilityFeature,
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  functionalUpdate,
  metaHelper,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import {ArrowDown, ArrowUp, ArrowUpDown} from 'lucide-react'
import type {CSSProperties, KeyboardEvent, MouseEvent, ReactNode} from 'react'

// The one table component (docs/conventions/tables.md): TanStack Table v9 for sorting and paging, the
// shadcn Table primitives for the markup, so every list looks and behaves the same. Search and filters
// stay with the page: it passes the rows that match.

/** Per-column styling, read by DataTable when it renders the header and cells. */
export interface DataTableColumnMeta {
  /** Classes for the <th>, such as a width. */
  headerClassName?: string
  /** Classes for every <td> in the column. */
  cellClassName?: string
  /** Where the sort control sits, for numeric or action columns. */
  align?: 'left' | 'center' | 'right'
  /** Classes for the column's footer cell (see `footer` on the column). */
  footerClassName?: string
  /** Clicks in this column's cells don't reach `onRowClick` (checkboxes, action buttons). */
  stopRowClick?: boolean
}

export const dataTableFeatures = tableFeatures({
  columnMeta: metaHelper<DataTableColumnMeta>(),
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {alphanumeric: sortFn_alphanumeric, text: sortFn_text, datetime: sortFn_datetime, basic: sortFn_basic},
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  columnVisibilityFeature,
})

type Features = typeof dataTableFeatures

/** Column helper bound to DataTable's features. Build columns at module scope, or in a useMemo. */
export function dataTableColumns<TData extends RowData>() {
  return createColumnHelper<Features, TData>()
}

export type {SortingState}

/** A one-column sort, as the persisted state of a page; `null` means the data's own order. */
export type TableSort = ColumnSort | null

export interface DataTablePaging {
  /** 1-based, as the pages have always stored it. */
  page: number
  onPageChange: (page: number) => void
  pageSize: PageSize
  /** The size picker shows when both are given. */
  sizeOptions?: PageSize[]
  onPageSizeChange?: (size: PageSize) => void
  /** Server paging: the rows are already this page, and this is the full count. */
  total?: number
  noun?: string
}

export interface DataTableProps<TData extends RowData> {
  data: TData[]
  columns: Parameters<typeof useTable<Features, TData>>[0]['columns']
  getRowId?: (row: TData) => string
  /** Controlled single-column sort (persist it with usePersistedState); omit for an unsortable table. */
  sort?: TableSort
  onSortChange?: (sort: TableSort) => void
  /** The server already sorted the rows. */
  manualSorting?: boolean
  /** Clicking a sorted column a third time returns to the data's own order. Default: asc ↔ desc only. */
  allowUnsorted?: boolean
  paging?: DataTablePaging
  /** Columns to hide, by id (`{subcode: false}`); the page owns and persists the choice. */
  columnVisibility?: ColumnVisibilityState
  emptyMessage?: ReactNode
  /**
   * Makes rows clickable, and focusable with Enter to open. Buttons and links in a cell should stop propagation
   * (`meta.stopRowClick`), or check `event.target`.
   */
  onRowClick?: (row: TData, event: MouseEvent<HTMLTableRowElement> | KeyboardEvent<HTMLTableRowElement>) => void
  rowClassName?: (row: Row<Features, TData>) => string | undefined
  /** Per-cell extras that depend on the row, such as a heatmap background. */
  getCellProps?: (cell: Cell<Features, TData, unknown>) => {style?: CSSProperties; className?: string} | undefined
  /** Wraps the table, such as `overflow-x-auto border-t` inside a Card. */
  containerClassName?: string
  /** Extra classes for the pagination footer. It already lines up with the cells' padding (`px-3`). */
  footerClassName?: string
}

/**
 * Renders a column's header or cell. Unlike TanStack's FlexRender, which mounts a function as a component,
 * this calls it: pages build columns inside the component (closing over state), so a new function every
 * render must not remount the cell, or an inline input loses focus on each keystroke. So a `cell` or
 * `header` function must not call hooks; put a component inside it when it needs one.
 */
function renderSlot<TProps extends object>(slot: unknown, props: TProps): ReactNode {
  if (typeof slot === 'function') return (slot as (props: TProps) => ReactNode)(props)
  return slot as ReactNode
}

/** Single-sort Updater → TableSort. DataTable only ever keeps one sorted column. */
function toTableSort(next: SortingState): TableSort {
  return next[0] ?? null
}

export function DataTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  sort,
  onSortChange,
  manualSorting,
  allowUnsorted,
  paging,
  columnVisibility,
  emptyMessage = 'Nothing here yet.',
  onRowClick,
  rowClassName,
  getCellProps,
  containerClassName,
  footerClassName,
}: DataTableProps<TData>) {
  const manualPagination = paging?.total !== undefined
  const total = paging?.total ?? data.length
  const pageSize = paging ? resolvePageSize(paging.pageSize, total) : Math.max(data.length, 1)
  // A persisted page can outlive its rows (a delete, a narrower search): show the last page instead of nothing.
  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  const page = paging ? Math.min(paging.page, lastPage) : 1
  const pagination: PaginationState = {pageIndex: page - 1, pageSize}
  const sorting: SortingState = sort ? [sort] : []

  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId,
    state: {sorting, pagination, columnVisibility: columnVisibility ?? {}},
    onSortingChange: (updater: Updater<SortingState>) =>
      onSortChange?.(toTableSort(functionalUpdate(updater, sorting))),
    onPaginationChange: (updater: Updater<PaginationState>) => {
      const next = functionalUpdate(updater, pagination)
      if (next.pageIndex !== pagination.pageIndex) paging?.onPageChange(next.pageIndex + 1)
    },
    manualSorting,
    manualPagination,
    rowCount: manualPagination ? total : undefined,
    enableSorting: !!onSortChange,
    enableMultiSort: false,
    enableSortingRemoval: !!allowUnsorted,
    sortDescFirst: false,
    autoResetPageIndex: false,
  })

  const rows = table.getRowModel().rows
  const columnCount = table.getVisibleLeafColumns().length
  // A totals row shows when any column defines `footer`.
  const hasFooter = table.getVisibleLeafColumns().some((c) => c.columnDef.footer !== undefined)
  const showPager = paging !== undefined && total > 0

  return (
    <>
      <div className={containerClassName}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const meta = header.column.columnDef.meta
                  const content = header.isPlaceholder
                    ? null
                    : renderSlot(header.column.columnDef.header, header.getContext())
                  if (!header.column.getCanSort()) {
                    return (
                      <TableHead key={header.id} className={meta?.headerClassName}>
                        {content}
                      </TableHead>
                    )
                  }
                  const dir = header.column.getIsSorted()
                  const Icon = dir === 'asc' ? ArrowUp : dir === 'desc' ? ArrowDown : ArrowUpDown
                  return (
                    <TableHead
                      key={header.id}
                      className={meta?.headerClassName}
                      aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                    >
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className={cn(
                          'flex items-center font-bold cursor-pointer',
                          meta?.align === 'center' && 'mx-auto',
                          meta?.align === 'right' && 'ml-auto',
                        )}
                      >
                        {content}
                        <Icon className={cn('h-3 w-3 ml-1', !dir && 'opacity-50')} />
                      </button>
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          {/* With nothing below it, the last row's border would sit on top of the Card's bottom padding. */}
          <TableBody className={cn(!showPager && '[&>tr:last-child]:border-b-0')}>
            {rows.map((row) => (
              <TableRow
                key={row.id}
                className={cn(onRowClick && 'cursor-pointer', rowClassName?.(row))}
                onClick={onRowClick ? (event) => onRowClick(row.original, event) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === 'Enter' && event.target === event.currentTarget)
                          onRowClick(row.original, event)
                      }
                    : undefined
                }
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    {...getCellProps?.(cell)}
                    className={cn(cell.column.columnDef.meta?.cellClassName, getCellProps?.(cell)?.className)}
                    onClick={cell.column.columnDef.meta?.stopRowClick ? (e) => e.stopPropagation() : undefined}
                  >
                    {renderSlot(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={columnCount} className="text-center text-muted-foreground py-8">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
          {hasFooter && rows.length > 0 && (
            <TableFooter>
              {table.getFooterGroups().map((group) => (
                <TableRow key={group.id}>
                  {group.headers.map((header) => (
                    <TableCell key={header.id} className={header.column.columnDef.meta?.footerClassName}>
                      {header.isPlaceholder ? null : renderSlot(header.column.columnDef.footer, header.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableFooter>
          )}
        </Table>
      </div>
      {showPager && (
        <div className={cn('px-3', footerClassName)}>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={paging.onPageChange}
            noun={paging.noun}
            size={paging.pageSize}
            sizeOptions={paging.sizeOptions}
            onSizeChange={paging.onPageSizeChange}
          />
        </div>
      )}
    </>
  )
}
