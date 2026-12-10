import {isPasskeyCancel} from '@/lib/passkey-cancel'
import {Sentry} from '@/lib/sentry'
import {MutationCache, QueryCache, QueryClient} from '@tanstack/react-query'

/**
 * The app's QueryClient, made once per router (src/router.tsx). The router puts it in its context,
 * so route loaders can fill the cache (src/lib/route-loaders.ts), and wraps the app in its provider.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {queries: {staleTime: 30_000}},
    queryCache: new QueryCache({
      onError: (error, query) => {
        // Skip the 401 throw from src/lib/api.ts and src/lib/server-fn.ts: it sends the browser to
        // /login, so it isn't a bug.
        if (error.message === 'Unauthorized') return
        Sentry.captureException(error, {tags: {queryKey: String(query.queryKey)}})
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        if (error.message === 'Unauthorized') return
        // A cancelled or timed-out passkey prompt (adding a passkey, or signing in with one).
        if (isPasskeyCancel(error)) return
        Sentry.captureException(error)
      },
    }),
  })
}
