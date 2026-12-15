# Tables (TanStack Table)

A list page's table is **`DataTable`** (`src/components/ui/data-table.tsx`), built on TanStack Table v9
(`@tanstack/react-table`, pinned to an exact version). It renders the shadcn `Table` primitives, the
sortable header buttons and the `Pagination` footer, so every list looks and behaves the same. It came in
with Phase 6 of [plans/tanstack-migration.md](../../plans/tanstack-migration.md).

## Use

- **Columns** come from `dataTableColumns<Row>()`, a column helper bound to DataTable's features. Build
  them at module scope; when a cell needs the page's handlers (delete, duplicate), build them in a
  function the page calls in `useMemo`.

  ```tsx
  // src/pages/groups-page.tsx
  const column = dataTableColumns<Group>()
  column.accessor('name', {header: 'Name', sortFn: 'text', meta: {cellClassName: 'font-medium'}})
  column.accessor((g) => g.memberCount ?? 0, {id: 'memberCount', header: 'Members', sortFn: 'basic'})
  column.display({id: 'actions', header: 'Actions', meta: {headerClassName: 'w-32'}, cell: ...})
  ```

- **Sorting:** a column with an accessor is sortable; give it a `sortFn` (`text` for names, `basic` for
  numbers and ISO dates, `alphanumeric`, `datetime`). The page owns the sort as one `TableSort`
  (`{id, desc}` or `null`) and persists it: `usePersistedState<TableSort>('groups.sort', {id: 'name',
desc: false})`, then `sort` / `onSortChange`. `allowUnsorted` adds a third click that clears it.
- **Paging:** every paged list offers the page-size picker and remembers its page and size in this browser.
  `useTablePaging(key, defaultSize)` (`src/hooks/use-table-paging.ts`) holds both; spread its `paging`
  and add the noun: `paging={{...paging, noun: 'groups'}}`. A page past the end shows the last page.
- **Server-side paging:** pass `SERVER_PAGE_SIZE_OPTIONS` (no "All"; the routes cap pageSize at 100), send
  the hook's `pageSize` with the query, and have the route loader read the same `<key>.size`.
- **Server-side lists** (People): pass the page's rows as `data`, the full count as `paging.total`, and
  `manualSorting`; the query key carries the sort and page.
- **Search and filters stay with the page.** It filters the rows and passes what matches.
- **Cells are plain functions.** DataTable calls `header` and `cell` instead of mounting them, so columns
  built in the page body (closing over state, like an inline edit) don't remount their inputs. A cell that
  needs a hook renders a small component (`<RecordedToggle passage={row.original} />`).
- **Row clicks:** `onRowClick(row, event)`. A checkbox or action column sets `meta.stopRowClick`.
- **Totals row:** give columns a `footer` (and `meta.footerClassName`); the row shows when there are rows.
- **Per-row cell styling** (a heatmap): `getCellProps={(cell) => ({style: ...})}`.
- Clickable rows are focusable, and Enter opens them.
- **Hidden columns:** `columnVisibility={{subcode: false}}`; the page owns and persists the choice.
- `meta`: `headerClassName`, `cellClassName`, `align`, `stopRowClick`. Also `rowClassName`, `emptyMessage`;
  `containerClassName` fits it into a Card: pass the wrapper classes there (`overflow-x-auto border-t`) rather than
  wrapping `DataTable` in a `div`, so the pagination footer stays a Card child and gets the Card's gap. The footer
  already lines up with the cells; `footerClassName` is only for extra classes.

## Don't

- Hand a `DataTable` a `paging` object without the size picker. Lint fails it
  (`central-flock-tables/paging-size-picker`); spread `useTablePaging`'s `paging`.
- Import `@/components/ui/table` in a page. Lint fails it (`central-flock-tables/use-data-table`,
  `lint/table-rules.js`). The one exception is a grid that isn't a list, like the Sunday School quarter
  grid (`stats-page.tsx`: grouped headers and a four-cell editor per department). It disables the rule on
  its import line and gives the reason.
- Sort or slice rows by hand in a `useMemo` for a table.
- Install `@tanstack/table-core` directly; `@tanstack/react-table` re-exports it.
