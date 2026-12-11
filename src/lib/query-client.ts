import {isPasskeyCancel} from '@/lib/passkey-cancel'
import {queryKeys} from '@/lib/query-keys'
import {Sentry} from '@/lib/sentry'
import {MutationCache, QueryCache, QueryClient} from '@tanstack/react-query'

/**
 * The app's QueryClient, made once per router (src/router.tsx). The router puts it in its context,
 * so route loaders can fill the cache (src/lib/route-loaders.ts), and wraps the app in its provider.
 */
export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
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
      // The top bar names the record on screen. Any saved change may have renamed it, and pages
      // don't know about the top bar, so refetch it here (one small query, only while shown).
      // Not awaited, so a save's own callbacks never wait on this refetch.
      onSuccess: () => {
        void client.invalidateQueries({queryKey: queryKeys.usagePageEntities})
      },
      onError: (error) => {
        if (error.message === 'Unauthorized') return
        // A cancelled or timed-out passkey prompt (adding a passkey, or signing in with one).
        if (isPasskeyCancel(error)) return
        Sentry.captureException(error)
      },
    }),
  })
  return client
}
