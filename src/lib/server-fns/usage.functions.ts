import {createServerFn} from '@tanstack/react-start'

import {inputObject} from './validate'

// Usage frecency's server functions (docs/conventions/server-functions.md), the same as /api/usage,
// which the legacy build still calls. Login and errors come from the global middleware in src/start.ts.

export const recordVisitFn = createServerFn({method: 'POST'})
  // The service answers a missing or relative path with "path required", as the route did.
  .validator((data: {path: string}) => ({path: inputObject(data).path}))
  .handler(async ({data}) => {
    const {recordVisit} = await import('../../../server/services/usage')
    return recordVisit(data.path)
  })

export const getSectionScoresFn = createServerFn({method: 'GET'}).handler(async () => {
  const {sectionScores} = await import('../../../server/services/usage')
  return sectionScores()
})

export const getRecentsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {recentEntities} = await import('../../../server/services/usage')
  return recentEntities()
})
