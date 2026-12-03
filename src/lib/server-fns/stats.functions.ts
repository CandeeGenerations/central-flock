import {createServerFn} from '@tanstack/react-start'

import {inputObject} from './validate'

// Stats' server functions (docs/conventions/server-functions.md), the same as /api/stats, which the
// legacy build still calls. Login and errors come from the global middleware in src/start.ts.

export const getStatsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {getStats} = await import('../../../server/services/stats')
  return getStats()
})

const optionalString = (value: unknown, name: string): string | undefined => {
  if (value === undefined || value === '') return undefined
  if (typeof value !== 'string') throw new Error(`Invalid input: ${name}`)
  return value
}

export const getStatsOverTimeFn = createServerFn({method: 'GET'})
  .validator((data: {from?: string; to?: string} | undefined) => {
    if (data === undefined) return {}
    const {from, to} = inputObject(data)
    return {from: optionalString(from, 'from'), to: optionalString(to, 'to')}
  })
  .handler(async ({data}) => {
    const {getStatsOverTime} = await import('../../../server/services/stats')
    return getStatsOverTime(data.from, data.to)
  })
