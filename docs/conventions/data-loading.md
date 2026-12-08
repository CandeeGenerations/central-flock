# Data loading: queryOptions factories

Every TanStack Query read goes through a `queryOptions` factory in `src/lib/queries/<section>.ts`.
The factory owns the query key and the fetch function, so a query has exactly one key wherever it
is used, and the route loaders in the TanStack Start port can prefetch the same thing a component
reads (`queryClient.ensureQueryData(peopleQueries.detail(id))`). Part of
[plans/tanstack-migration.md](../../plans/tanstack-migration.md) Phase 4, step 2. Route loaders
prefetch with these factories through `preloadQuery` ([routes.md](./routes.md)).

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

## Enforced by lint

`lint/query-rules.js`, registered in `.oxlintrc.json`, fails `pnpm lint` on:

- **`central-flock/no-inline-query-key`:** a `queryKey: [...]` array written by hand. Building on a
  key entry is fine, as the command palette's providers do: `[...queryKeys.people, 'search-index']`.
- **`central-flock/no-query-fn-outside-factories`:** a `queryFn` outside `src/lib/queries/`.

Exempt: `src/lib/queries/`, `src/lib/query-keys.ts`, the `src/lib/*-api.ts` files (some sections
keep their own keys objects there, such as `schedulesKeys`), tests, and
`src/lib/search/use-search-index.ts`, which runs the palette providers' `fetch` functions.

## Where keys live

Most sections' keys are in `queryKeys`. A few sections keep theirs next to their API functions and
the factories build on those: `schedulesKeys`, `musicScheduleKeys`, `musicScanKeys`,
`workersNotesKeys`, `nurseryKeys` and `sundaySchoolRollKeys`. Key functions that take an id or
filters return the section's prefix when called with none (`queryKeys.person()`,
`queryKeys.nonMembers()`), for invalidating all of them.

## Status

Every section is on factories (Phase 4 step 2, done 2026-12-02): `src/lib/queries/` has one file per
section. Some older sections, Devotions in particular, still spread their keys over several
prefixes; that's recorded in the factory files and fine to tidy up when a section is next touched.
