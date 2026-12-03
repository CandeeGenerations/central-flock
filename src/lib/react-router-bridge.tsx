import {useRouter, useRouterState} from '@tanstack/react-router'
import {type ReactNode, useMemo} from 'react'
import {type Navigator, Router, type To, createPath} from 'react-router-dom'

const toHref = (to: To) => (typeof to === 'string' ? to : createPath(to))

/**
 * Phase 4 step 4 only; goes with React Router in step 5. TanStack Router owns the URL, but the shell
 * and the pages still in the catch-all route use react-router-dom's hooks. This <Router> gives them
 * TanStack Router's location and sends each of their navigations through TanStack Router's history:
 *
 * - a legacy page's navigate('/people') lands on the People file route, and Back and Forward work
 *   across both;
 * - blockers registered with TanStack Router's useBlocker (src/hooks/use-unsaved-changes.ts) see
 *   React Router's navigations too.
 *
 * It reads the resolved location, so a page keeps showing until the next route has loaded.
 */
export function ReactRouterBridge({children}: {children: ReactNode}) {
  const router = useRouter()
  const location = useRouterState({select: (s) => s.resolvedLocation ?? s.location})
  const navigator = useMemo<Navigator>(
    () => ({
      createHref: toHref,
      push: (to, state) => router.history.push(toHref(to), state),
      replace: (to, state) => router.history.replace(toHref(to), state),
      go: (delta) => router.history.go(delta),
    }),
    [router],
  )

  return (
    <Router
      location={{
        pathname: location.pathname,
        search: location.searchStr,
        hash: location.hash ? `#${location.hash}` : '',
        state: location.state,
        key: location.state.__TSR_key ?? 'default',
      }}
      navigator={navigator}
    >
      {children}
    </Router>
  )
}
