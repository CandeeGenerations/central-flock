import type {EnsureQueryDataOptions, QueryClient, QueryKey} from '@tanstack/react-query'

/** What the _app layout route (src/routes/_app.tsx) puts in every page route's context. */
export type AppRouteContext = {queryClient: QueryClient; signedIn: boolean}

/**
 * A route loader's way to fill the cache before the page renders (docs/conventions/routes.md):
 * `loader: ({context}) => preloadQuery(context, peopleQueries.detail(id))`.
 *
 * - Cached data is used at once and refreshed in the background (revalidateIfStale), so going back
 *   to a page never waits.
 * - Skipped when signed out: the layout shows the login page, and a request would only send the
 *   browser to /login.
 * - A failed request doesn't fail the route: the page's own useQuery shows the error, as it did
 *   before routes had loaders.
 */
export async function preloadQuery<TQueryFnData, TKey extends QueryKey>(
  context: AppRouteContext,
  options: EnsureQueryDataOptions<TQueryFnData, Error, TQueryFnData, TKey>,
): Promise<void> {
  if (!context.signedIn) return
  await context.queryClient.ensureQueryData({...options, revalidateIfStale: true}).catch(() => undefined)
}
