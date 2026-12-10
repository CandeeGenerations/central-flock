import {queryKeys} from '@/lib/query-keys'
import {fetchSignInOverview} from '@/lib/sign-in-api'
import {queryOptions} from '@tanstack/react-query'

// Settings → Sign-in (docs/conventions/data-loading.md). Invalidate queryKeys.signIn after adding,
// renaming or removing a Passkey.

export const signInQueries = {
  /** Whether sign-in is on in this copy, and the Owner's Passkeys. */
  overview: () =>
    queryOptions({
      queryKey: queryKeys.signIn,
      queryFn: fetchSignInOverview,
    }),
}
