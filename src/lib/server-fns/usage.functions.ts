import {createServerFn} from '@tanstack/react-start'

import {inputObject} from './validate'

// Usage frecency's server functions (docs/conventions/server-functions.md), the same as /api/usage
// under Express. Login and errors come from the global middleware in src/start.ts.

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

// The name of the record the page at this path shows ("Pastor Smith"), or null: the top bar's title.
export const getPageEntityFn = createServerFn({method: 'GET'})
  .validator((data: {path: string}) => {
    const {path} = inputObject(data)
    if (typeof path !== 'string') throw new Error('Invalid input: path')
    return {path}
  })
  .handler(async ({data}) => {
    const {resolvePageEntity} = await import('../../../server/services/usage-entity-resolver')
    return resolvePageEntity(data.path)
  })
