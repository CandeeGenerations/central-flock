import {createServerFn} from '@tanstack/react-start'

import type {WeekAheadInput} from '../../../server/services/week-ahead'
import {inputObject} from './validate'

// Home's server functions (docs/conventions/server-functions.md). The login check and error handling
// come from the global middleware in src/start.ts. Server code is imported inside the handler: the
// database opens on import, and this module also loads while the build prerenders the shell.

/** The Home page summary. */
export const getHome = createServerFn({method: 'GET'}).handler(async () => {
  const {getHomeSummary} = await import('../../../server/services/home-summary')
  return getHomeSummary()
})

/** The Week Ahead: seven days of services, events, scheduled messages and celebrations. */
export const getWeekAheadFn = createServerFn({method: 'GET'})
  .validator((data: WeekAheadInput) => inputObject(data) as unknown as WeekAheadInput)
  .handler(async ({data}) => {
    const {getWeekAhead, validateWeekAheadInput} = await import('../../../server/services/week-ahead')
    return getWeekAhead(validateWeekAheadInput(data as unknown as Record<string, unknown>))
  })
