import {createRouter} from '@tanstack/react-router'

import {routeTree} from './routeTree.gen'

// TanStack Start's router (plans/tanstack-migration.md, Phase 4). During the port, the splat route
// (routes/$.tsx) hosts the whole legacy React Router app; sections move into their own file routes
// one at a time.
export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
  })
}
