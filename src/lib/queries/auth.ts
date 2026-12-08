import {checkAuthStatus} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// The login check (docs/conventions/data-loading.md). AuthGate in src/components/app-shell.tsx reads it
// to choose between the login page and the app, and the _app layout route (src/routes/_app.tsx) reads
// it before the page loaders run. Invalidate queryKeys.authStatus after logging in or out.

export const authQueries = {
  /** Whether a password is required and whether this browser is signed in. */
  status: () =>
    queryOptions({
      queryKey: queryKeys.authStatus,
      queryFn: checkAuthStatus,
    }),
}
