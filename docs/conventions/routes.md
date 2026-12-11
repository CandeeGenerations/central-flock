# Routes: TanStack Router file routes

Every page is a file route under `src/routes/_app/`. The `_app` layout route
(`src/routes/_app.tsx`) wraps them in the environment bar, the theme, the login gate and the shell
(`src/components/app-shell.tsx`). Its name starts with `_`, so it adds nothing to the URL:
`src/routes/_app/people/index.tsx` is `/people`. Part of
[plans/tanstack-migration.md](../../plans/tanstack-migration.md) Phase 4, step 4: People and Groups
were the pilot, and every section followed in #80–#85.

## Unknown URLs and the shell

Every page has a file route. `src/routes/_app/$.tsx` matches any other path and shows
`NotFoundPage` inside the shell; a `notFoundComponent` can't do that here, because `_app` is pathless
and TanStack Router would fall back to the root's bare "Not Found".

The shell (sidebar, tab bar, Cmd+K, keyboard shortcuts) uses TanStack Router too. Nav entries in
`src/lib/nav-config.ts` are typed as `AppPath` (`src/lib/navigate-href.ts`), a path in the route
tree, so a renamed route fails the type check. A URL that only exists at runtime, such as a Cmd+K
result, a Recents path from the server or the mobile FAB's `/people?add=1`, goes through
`useNavigateHref()`, which hands the href to `router.navigate({href})`; its search params still pass
the route's `validateSearch`. The unsaved-changes guard (`useUnsavedChanges`, built on `useBlocker`)
holds every one of these navigations.

## Use

- **One file per URL**: `index.tsx` for the section's list, `$id.tsx` for a detail page, nested
  folders for deeper paths. Route ids start with `/_app`.
- **Name the page** with `staticData: {pageName: '…'}` on its route ("Contacts", "Document Settings ·
  Nursery"). The shell's top bar shows a breadcrumb trail of these down the URL (nav group, then each
  path above the page that has a route, then the page; `·` parts become their own crumbs), and a Pin
  starts with the page's as its label. A page that shows one record (`/people/42`) is named by that
  record instead, through the section's resolver in `server/services/usage-entity-resolver.ts`;
  `pageName` is its fallback, and `namedByRecord: false` keeps the pageName ("Message Detail"). A page
  whose title follows a search param sets `searchPageNames` (`{editMessageId: 'Edit Scheduled
Message'}`). A test (`src/lib/page-name.test.ts`) fails on a route without a pageName.
- **Pages stay in `src/pages/`.** The route file holds what the router needs first (search schema,
  loader, code splitting) and names the page as its `component`. A page reads its route with
  `getRouteApi('/_app/<path>')`, never by importing `Route` from the route file.
- **Validate search params with Zod** (`validateSearch: z.object({...})`). Give every field
  `.optional().catch(undefined)` (or a default), so a hand-edited or old URL falls back instead of
  failing the route. TanStack Router parses values as JSON: `?add=1` is the number `1`.
- **Update search params with the function form** so the others are kept:
  `navigate({search: (prev) => ({...prev, add: undefined}), replace: true})`. Pass `from` (the
  route's full path, `'/people/'` for an index route) to `useNavigate` so `prev` is typed.
- **Load with `preloadQuery`** (`src/lib/route-loaders.ts`) and the section's `queryOptions`
  factories ([data-loading.md](./data-loading.md)). It uses cached data at once and refreshes it in
  the background, skips loading when signed out, and leaves a failed request to the page's own
  `useQuery`. Preload what the page shows first, not dialogs or other tabs.
- **Pages keep reading with `useQuery`** and the same factory, so mutations and invalidation work
  as before.
- **Code splitting follows ADR 0036.** The daily core (Home, People, Groups, Messages, Settings)
  sets `codeSplitGroupings: []` so the page stays in the main chunk, as does the `_app`
  layout. Every other route leaves it out and Start splits the page into its own chunk.
- **Links are typed**: `Link` and `navigate` take a route path and `params`. A path that only exists
  at runtime (the server's "Jump back in" entries) is cast with `as LinkProps['to']`; TanStack
  Router still resolves it against the route tree.
- **History state** (what compose receives from Duplicate and the RSVP list) is typed by extending
  `HistoryState` in `@tanstack/react-router`, next to the page that reads it.

Example:

```tsx
// src/routes/_app/people/index.tsx
export const Route = createFileRoute('/_app/people/')({
  validateSearch: z.object({
    add: z.literal(1).optional().catch(undefined),
  }),
  codeSplitGroupings: [],
  loader: ({context}) =>
    Promise.all([
      preloadQuery(context, peopleQueries.list(storedPeopleListParams())),
      preloadQuery(context, groupsQueries.list()),
    ]),
  component: PeoplePage,
})

// src/pages/people-page.tsx
const routeApi = getRouteApi('/_app/people/')

export function PeoplePage() {
  const navigate = useNavigate({from: '/people/'})
  const addFromParam = routeApi.useSearch().add === 1
  // ...
  navigate({to: '/people/$id', params: {id: String(person.id)}})
}
```

## Don't

- Import `react-router-dom` or `react-router`. TanStack Router is the only router (lint-enforced).
- Use `useNavigateHref` for a path known in code. It skips the type check; use `Link` or `navigate`.
- Build a TanStack Router path by hand (``to={`/people/${id}`}``). Use `to` with `params`.
- Throw from a loader for a failed fetch. The page shows the error, as it did before loaders.
- Fetch in a loader without the section's `queryOptions` factory, or `await` data the page doesn't
  show first.
- Export a component from a route file. That puts it in the main chunk.
- Replace the URL and then push a new one in the same tick, such as closing a `?new=1` dialog and
  then navigating to the record it created. TanStack Router merges the two, so the replace is lost
  and Back reopens the dialog. Await the first navigation (`await navigate(...)`) before the second.
