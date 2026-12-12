# Client collections (TanStack DB)

Phase 8 of [plans/tanstack-migration.md](../../plans/tanstack-migration.md) put list pages on
**TanStack DB** (`@tanstack/db`, `@tanstack/react-db` and `@tanstack/query-db-collection`, release
candidates pinned to exact versions until 1.0). It started as a pilot on People and Groups and became
the standard on 2026-12-11.

**When to use a collection:** a page that loads a whole, small table and edits rows in place (toggles,
deletes, reorders), where the change should show at once and roll back if the server refuses. Today
that is People, Groups, Home's Pins and an RSVP list's entries.

**When not to:** a list the server pages and filters (Devotions, Messages), a detail page, or a form.
Those keep `queryOptions` factories ([data-loading.md](./data-loading.md)).

## Use

- **Collections live in one file:** `src/lib/collections/index.ts`. Each collection loads its whole
  table once through TanStack Query and keys it under the section's `queryKeys` entry plus
  `'collection'`, so the invalidations the rest of the app already does refresh it too. Get them with
  `useCollections()` in a component, or `collectionsFor(context.queryClient)` in a route loader. Each
  QueryClient gets its own set.
- **A loader preloads the collection:**

  ```ts
  // src/routes/_app/groups/index.tsx
  loader: ({context}) => collectionsFor(context.queryClient).groups.preload(),
  ```

- **A page filters, searches and sorts on the client** with `useLiveQuery` and the query builder's
  operators (`eq`, `or`, `ilike`, `coalesce`, `concat`). The live query updates as you type and when
  the collection changes. Values captured from React state are part of the query's identity, so no
  deps array is needed.

  ```tsx
  // src/pages/people-page.tsx
  const {data: people = []} = useLiveQuery({
    query: (q) => {
      let query = q.from({person: peopleCollection})
      if (statusFilter !== 'all') query = query.where(({person}) => eq(person.status, statusFilter))
      return query.orderBy(({person}) => person[sort], {direction: sortDir, nulls: 'last'})
    },
  })
  ```

- **Edits are optimistic:** `collection.update(id, (draft) => {...})` and `collection.delete(id)`
  change the table at once. The collection's `onUpdate` / `onDelete` handler calls the server
  function, awaits `collection.utils.refetch()` and then invalidates the section's other queries.
  If the server refuses, the change rolls back. Use `tx.when('settled')` for the toast.

## Don't

- Return a bare `true` from `.where()` to mean "no filter". The query builder throws. Add the
  `.where()` only when the filter applies.
- Compare with `===`, `<` or `>` inside a query. Use the operator functions.
- Write a collection in a page, or give it a query key outside `src/lib/collections/`.
- Pass `{refetch: false}` from a handler. 1.0 RC dropped it; refetch, or write the server's row in
  with `collection.utils.writeUpsert`.
- Hand-write optimistic `onMutate` / rollback code for a table that has a collection. The collection
  does that.
