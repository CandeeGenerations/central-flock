import {checkAuthStatus} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// The login check (docs/conventions/data-loading.md). AuthGate in src/App.tsx reads it to choose
// between the login page and the app; invalidate queryKeys.authStatus after logging in or out.

export const authQueries = {
  /** Whether a password is required and whether this browser is signed in. */
  status: () =>
    queryOptions({
      queryKey: queryKeys.authStatus,
      queryFn: checkAuthStatus,
    }),
}
