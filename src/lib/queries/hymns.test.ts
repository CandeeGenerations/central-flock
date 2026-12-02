import {queryKeys} from '@/lib/query-keys'
import {describe, expect, it} from 'vitest'

import {hymnsQueries} from './hymns'

describe('hymns query factories', () => {
  it('give a hymn search one cache entry whether the id is a number or a route param', () => {
    expect(hymnsQueries.search(2).queryKey).toEqual(hymnsQueries.search('2').queryKey)
  })

  it('keep the searches page and the prep page recent list under queryKeys.hymnSearches', () => {
    for (const params of [{q: 'x', page: 1, pageSize: 20}, {pageSize: 8}]) {
      const key = hymnsQueries.searches(params).queryKey
      expect(key.slice(0, queryKeys.hymnSearches.length)).toEqual([...queryKeys.hymnSearches])
    }
  })
})
