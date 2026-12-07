import {LegacyRoutes} from '@/legacy-routes'
import {createFileRoute} from '@tanstack/react-router'

// Every path no file route has claimed yet: React Router matches it against the pages still in
// src/legacy-routes.tsx. As each section gets its own file routes (Phase 4 step 4), it stops landing
// here; when nothing does, this route goes (step 5).
export const Route = createFileRoute('/_app/$')({
  // Kept in the main chunk: it is only the route table, and every page behind it is a React.lazy
  // import in src/legacy-routes.tsx. The daily core is in file routes now (ADR 0036).
  codeSplitGroupings: [],
  component: LegacyRoutes,
})
