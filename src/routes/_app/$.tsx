import {LegacyRoutes} from '@/legacy-routes'
import {createFileRoute} from '@tanstack/react-router'

// Every path no file route has claimed yet: React Router matches it against the pages still in
// src/legacy-routes.tsx. As each section gets its own file routes (Phase 4 step 4), it stops landing
// here; when nothing does, this route goes (step 5).
export const Route = createFileRoute('/_app/$')({
  // Holds the legacy daily core (Home, Messages, Settings): kept in the main chunk (ADR 0036). The
  // other legacy pages are React.lazy imports in src/legacy-routes.tsx, split as before.
  codeSplitGroupings: [],
  component: LegacyRoutes,
})
