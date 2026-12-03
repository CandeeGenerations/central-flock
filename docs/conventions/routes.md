# Routes: TanStack Router file routes

Every page is a file route under `src/routes/_app/`. The `_app` layout route
(`src/routes/_app.tsx`) wraps them in the environment bar, the theme, the login gate and the shell
(`src/components/app-shell.tsx`). Its name starts with `_`, so it adds nothing to the URL:
`src/routes/_app/people/index.tsx` is `/people`. Part of
[plans/tanstack-migration.md](../../plans/tanstack-migration.md) Phase 4, step 4. People and Groups
were the pilot.

## During the port (until step 5)

Pages no file route has claimed yet still run on React Router. The catch-all route
(`src/routes/_app/$.tsx`) renders `src/legacy-routes.tsx`, where React Router matches them as it
always did. `ReactRouterBridge` (`src/lib/react-router-bridge.tsx`) gives React Router TanStack
Router's location and sends each React Router navigation through TanStack Router's history. So:

- the shell (sidebar, tab bar, Cmd+K palette) and the legacy pages keep `react-router-dom`'s hooks,
  and their links into a ported page land on its file route;
- Back and Forward work across both;
- the unsaved-changes guard (`useUnsavedChanges`) uses TanStack Router's `useBlocker`, which holds
  navigations from both routers.

Porting a section, in one PR:

1. Add its file routes under `src/routes/_app/<section>/`, following the example below.
2. Delete its `<Route>`s (and their lazy imports) from `src/legacy-routes.tsx`. Turn a
   `<Navigate>` redirect into a route with `beforeLoad: () => { throw redirect({to: ...}) }`.
3. In its pages, swap `react-router-dom` for TanStack Router: `useParams` for
   `routeApi.useParams()`, `useSearchParams` for `validateSearch` plus `routeApi.useSearch()`, and
   `navigate('/x/' + id)` for `navigate({to: '/x/$id', params: {id: String(id)}})`.
4. Switch links into the section to TanStack Router's `Link` and `useNavigate`. Search for its
   paths in `LegacyLink` and `useLegacyNavigate` calls; links from legacy pages and the shell can
   wait for step 5.
5. Check the Cmd+K palette and `nav-config.ts` still point at the right paths (CLAUDE.md → Command
   palette).

## Use

- **One file per URL**: `index.tsx` for the section's list, `$id.tsx` for a detail page, nested
  folders for deeper paths. Route ids start with `/_app`.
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
  sets `codeSplitGroupings: []` so the page stays in the main chunk, as do the `_app` layout and
  the catch-all. Every other route leaves it out and Start splits the page into its own chunk.
- **Links to a page that is still in the catch-all** use `LegacyLink` / `useLegacyNavigate`
  (`src/lib/legacy-navigation.ts`) with the URL as a string. TanStack Router's `Link` only accepts
  paths in its route tree.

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

- Add a page to `src/legacy-routes.tsx`. New pages are file routes.
- Import `react-router-dom` in a ported page, except through `src/lib/legacy-navigation.ts`.
- Build a TanStack Router path by hand (``to={`/people/${id}`}``). Use `to` with `params`.
- Throw from a loader for a failed fetch. The page shows the error, as it did before loaders.
- Fetch in a loader without the section's `queryOptions` factory, or `await` data the page doesn't
  show first.
- Export a component from a route file. That puts it in the main chunk.
