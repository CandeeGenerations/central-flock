# Data loading: queryOptions factories

Every TanStack Query read goes through a `queryOptions` factory in `src/lib/queries/<section>.ts`.
The factory owns the query key and the fetch function, so a query has exactly one key wherever it
is used, and the route loaders in the TanStack Start port can prefetch the same thing a component
reads (`queryClient.ensureQueryData(peopleQueries.detail(id))`). Part of
[plans/tanstack-migration.md](../../plans/tanstack-migration.md) Phase 4, step 2; route loaders
come in step 4.

## Use

- **One object per section**, `<section>Queries`, one method per query:
  `peopleQueries.list(params)`, `peopleQueries.detail(id)`, `groupsQueries.nonMembers(groupId, search)`.
- **Build keys from `queryKeys`** (`src/lib/query-keys.ts`) and keep every key of a section under
  that section's prefix, so `invalidateQueries({queryKey: queryKeys.people})` still refreshes every
  list, search and detail.
- **Accept ids as `number | string`** when a route param can be either, and normalise in the key
  (`queryKeys.person(id)` stringifies), so `detail(5)` and `detail('5')` share one cache entry.
- **Spread the factory into the hook, and add screen-specific options there:** `enabled`,
  `placeholderData`, `staleTime` for that screen, `select`.
- **Use `infiniteQueryOptions`** for paged "load more" lists, with the paging logic in the
  factory.
- **Invalidate with `queryKeys`**, never a hand-written array.

Example:

```ts
// src/lib/queries/people.ts
export const peopleQueries = {
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.person(id),
      queryFn: () => fetchPerson(Number(id)),
    }),
}

// src/pages/person-detail-page.tsx
const {data: person} = useQuery({...peopleQueries.detail(id ?? 0), enabled: !!id})
```

## Don't

- Write `queryKey: ['person', id]` inline. A hand-written key drifts from the real one: before the
  factories, `['person', 5]` and `queryKeys.person(5)` (`['person', '5']`) were separate cache
  entries, so saving a person left the schedule editor and person picker showing stale data.
- Call a fetch function in `queryFn` directly in a component. Add a factory method.
- Put a query outside its section's prefix, which stops invalidation from reaching it.

## Status

People and Groups are converted. The other sections still use `queryKeys` with inline `queryFn`s;
each moves to a factory in turn (step 2), before its routes are ported (step 4).
