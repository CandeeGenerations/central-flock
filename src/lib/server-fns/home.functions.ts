import {createServerFn} from '@tanstack/react-start'

// Home's server functions (docs/conventions/server-functions.md). The login check and error handling
// come from the global middleware in src/start.ts. Server code is imported inside the handler: the
// database opens on import, and this module also loads while the build prerenders the shell.

/** The Home page summary; the same data as GET /api/home, which the legacy build still calls. */
export const getHome = createServerFn({method: 'GET'}).handler(async () => {
  const {getHomeSummary} = await import('../../../server/services/home-summary')
  return getHomeSummary()
})
