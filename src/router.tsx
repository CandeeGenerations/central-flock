import {RouteErrorFallback} from '@/components/page-error-boundary'
import {PageSpinner} from '@/components/ui/spinner'
import {createQueryClient} from '@/lib/query-client'
import {Sentry} from '@/lib/sentry'
import {QueryClientProvider} from '@tanstack/react-query'
import {createRouter} from '@tanstack/react-router'

import {routeTree} from './routeTree.gen'

// TanStack Start's router (plans/tanstack-migration.md, Phase 4). Every page is a file route under
// src/routes/_app/ (docs/conventions/routes.md); src/routes/_app/$.tsx is the not-found page.
export function getRouter() {
  const queryClient = createQueryClient()
  return createRouter({
    routeTree,
    context: {queryClient},
    scrollRestoration: true,
    // TanStack Query decides when data is stale, not the router's own cache.
    defaultPreloadStaleTime: 0,
    defaultPendingComponent: PageSpinner,
    defaultErrorComponent: RouteErrorFallback,
    defaultOnCatch: (error) => Sentry.captureException(error),
    Wrap: ({children}) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  })
}
