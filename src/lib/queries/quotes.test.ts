import {queryKeys} from '@/lib/query-keys'
import {describe, expect, it} from 'vitest'

import {quotesQueries} from './quotes'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('quotes query factories', () => {
  it('give a quote and a research search one cache entry whether the id is a number or a route param', () => {
    expect(quotesQueries.detail(4).queryKey).toEqual(quotesQueries.detail('4').queryKey)
    expect(quotesQueries.detail(4).queryKey).toEqual(queryKeys.quote(4))
    expect(quotesQueries.search(6).queryKey).toEqual(quotesQueries.search('6').queryKey)
  })

  it('keep lists, authors and research searches under queryKeys.quotes', () => {
    startsWith(quotesQueries.list({q: 'x', author: 'Spurgeon', page: 1}).queryKey, queryKeys.quotes)
    startsWith(quotesQueries.authors().queryKey, queryKeys.quotes)
    startsWith(quotesQueries.searches({page: 1}).queryKey, queryKeys.quoteSearches)
    startsWith(quotesQueries.searches({page: 1}).queryKey, queryKeys.quotes)
    startsWith(quotesQueries.search(6).queryKey, queryKeys.quotes)
  })
})
