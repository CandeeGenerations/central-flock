import {PageErrorBoundary} from '@/components/page-error-boundary'
import {PageSpinner} from '@/components/ui/spinner'
import {Suspense} from 'react'
import {Routes} from 'react-router-dom'

// The pages not yet ported to TanStack Router file routes (Phase 4 step 4), matched by React Router
// inside the catch-all route (src/routes/_app/$.tsx). Every section has its file routes now, so the
// list is empty and an unknown path renders nothing, as before. This file and the catch-all go in
// the follow-up that closes step 4.
export function LegacyRoutes() {
  return (
    <PageErrorBoundary>
      <Suspense fallback={<PageSpinner />}>
        <Routes />
      </Suspense>
    </PageErrorBoundary>
  )
}
