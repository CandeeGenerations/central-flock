import {queryKeys} from '@/lib/query-keys'
import {describe, expect, it} from 'vitest'

import {sermonsQueries} from './sermons'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('sermons query factories', () => {
  it('give a sermon one cache entry whether the id is a number or a route param', () => {
    expect(sermonsQueries.detail(3).queryKey).toEqual(sermonsQueries.detail('3').queryKey)
    expect(sermonsQueries.detail(3).queryKey).toEqual(queryKeys.sermon(3))
    expect(sermonsQueries.quoteContext(3, 9).queryKey).toEqual(sermonsQueries.quoteContext('3', '9').queryKey)
  })

  it('keep every sermons key under queryKeys.sermons, so invalidating it covers them', () => {
    startsWith(sermonsQueries.list({q: 'grace', page: 2, pageSize: 25}).queryKey, queryKeys.sermons)
    startsWith(sermonsQueries.series().queryKey, queryKeys.sermons)
    startsWith(sermonsQueries.detail(3).queryKey, queryKeys.sermons)
    startsWith(sermonsQueries.quoteContext(3, 9).queryKey, queryKeys.sermons)
  })
})
