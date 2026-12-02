import {nurseryKeys} from '@/lib/nursery-query-keys'
import {nurserySchedulesProvider} from '@/lib/search/providers/nursery-schedules'
import {describe, expect, it} from 'vitest'

import {nurseryQueries} from './nursery'

describe('nurseryQueries', () => {
  it('give a schedule one cache entry whether the id is a number or a route param', () => {
    expect(nurseryQueries.schedule(6).queryKey).toEqual(nurseryQueries.schedule('6').queryKey)
    expect(nurseryQueries.schedule('6').queryKey).toEqual(['nursery-schedule', 6])
  })

  it('keep every schedule detail under nurseryKeys.schedule(), which a worker change invalidates', () => {
    const prefix = nurseryKeys.schedule()
    expect(nurseryQueries.schedule(6).queryKey.slice(0, prefix.length)).toEqual([...prefix])
  })

  it('share the schedules list with the palette', () => {
    expect(nurserySchedulesProvider.queryKey).toEqual(nurseryQueries.schedules().queryKey)
  })
})
