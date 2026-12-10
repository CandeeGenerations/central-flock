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
- **Paging:** `paging={{page, onPageChange, pageSize, noun}}`, with `page` 1-based and persisted like
  before. `sizeOptions` + `onPageSizeChange` add the size picker. A page past the end shows the last
  page.
- **Server-side lists** (People): pass the page's rows as `data`, the full count as `paging.total`, and
  `manualSorting`; the query key carries the sort and page.
- **Search and filters stay with the page.** It filters the rows and passes what matches.
- **Cells are plain functions.** DataTable calls `header` and `cell` instead of mounting them, so columns
  built in the page body (closing over state, like an inline edit) don't remount their inputs. A cell that
  needs a hook renders a small component (`<RecordedToggle passage={row.original} />`).
- **Row clicks:** `onRowClick(row, event)`. A checkbox or action column sets `meta.stopRowClick`.
- **Hidden columns:** `columnVisibility={{subcode: false}}`; the page owns and persists the choice.
- `meta`: `headerClassName`, `cellClassName`, `align`, `stopRowClick`. Also `rowClassName`, `emptyMessage`;
  `containerClassName` / `footerClassName` fit it into a Card.

## Don't

- Import `@/components/ui/table` or `sortable-table-head` in a page. Lint fails it
  (`central-flock-tables/use-data-table`, `lint/table-rules.js`); pages not yet converted are listed in
  the override that turns it off, and the list shrinks as each section moves.
- Sort or slice rows by hand in a `useMemo` for a table.
- Install `@tanstack/table-core` directly; `@tanstack/react-table` re-exports it.
