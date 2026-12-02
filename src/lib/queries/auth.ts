import {checkAuthStatus} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// docs/conventions/data-loading.md. Log in and log out invalidate queryKeys.authStatus.

export const authQueries = {
  /** Whether a password is required and whether this browser is signed in. */
  status: () =>
    queryOptions({
      queryKey: queryKeys.authStatus,
      queryFn: checkAuthStatus,
    }),
}
