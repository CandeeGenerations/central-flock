import {queryKeys} from '@/lib/query-keys'
import {devotionPassagesProvider} from '@/lib/search/providers/devotion-passages'
import {devotionsProvider} from '@/lib/search/providers/devotions'
import {gwendolynDevotionsProvider} from '@/lib/search/providers/gwendolyn-devotions'
import {describe, expect, it} from 'vitest'

import {type DevotionListFilters, devotionsQueries} from './devotions'
import {gwendolynDevotionsQueries} from './gwendolyn-devotions'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

const filters: DevotionListFilters = {
  search: 'john',
  types: ['original'],
  status: 'all',
  pipeline: [],
  flagged: 'all',
  months: [],
  page: 1,
  sort: 'date',
  sortDir: 'desc',
}

describe('devotions query factories', () => {
  it('give a devotion one cache entry whether the id is a number or a route param', () => {
    expect(devotionsQueries.detail(5).queryKey).toEqual(devotionsQueries.detail('5').queryKey)
    expect(devotionsQueries.chainAudit(5).queryKey).toEqual(devotionsQueries.chainAudit('5').queryKey)
    expect(devotionsQueries.scanDraft(3).queryKey).toEqual(devotionsQueries.scanDraft('3').queryKey)
  })

  it('keep the list, swap picker and search index under queryKeys.devotions', () => {
    startsWith(devotionsQueries.list(filters).queryKey, queryKeys.devotions)
    startsWith(devotionsQueries.swapPicker('x').queryKey, queryKeys.devotions)
    startsWith(devotionsProvider.queryKey, queryKeys.devotions)
  })

  it('keep every devotion detail under queryKeys.devotion()', () => {
    startsWith(devotionsQueries.detail(5).queryKey, queryKeys.devotion())
  })

  it('share one passage pool between the pool page, the pickers and the search index', () => {
    // The pickers used ['available-passages-picker'], so a pool change left them stale.
    startsWith(devotionsQueries.passagesPool('available').queryKey, queryKeys.passagesPool())
    startsWith(devotionsQueries.passagesPool().queryKey, queryKeys.passagesPool())
    startsWith(devotionPassagesProvider.queryKey, queryKeys.passagesPool())
    expect(devotionsQueries.passagesPool().queryKey).toEqual(devotionsQueries.passagesPool('all').queryKey)
  })

  it('give a scripture lookup one entry with or without the default includeRevisits', () => {
    expect(devotionsQueries.scriptureLookup('John 3').queryKey).toEqual(
      devotionsQueries.scriptureLookup('John 3', false).queryKey,
    )
    startsWith(devotionsQueries.scriptureLookup('John 3', true).queryKey, queryKeys.scriptureLookup())
  })

  it('keep scan drafts and each saved draft under queryKeys.scanDrafts', () => {
    startsWith(devotionsQueries.scanDraft(3).queryKey, queryKeys.scanDrafts)
  })

  it('keep the chain under queryKeys.devotionChain()', () => {
    startsWith(devotionsQueries.chain([1, 2]).queryKey, queryKeys.devotionChain())
  })
})

describe('gwendolyn devotions query factories', () => {
  it('give a devotional one cache entry whether the id is a number or a route param', () => {
    expect(gwendolynDevotionsQueries.detail(4).queryKey).toEqual(gwendolynDevotionsQueries.detail('4').queryKey)
    expect(gwendolynDevotionsQueries.detail('4').queryKey).toEqual(queryKeys.gwendolynDevotional(4))
  })

  it('keep every list page and the search index under queryKeys.gwendolynDevotions()', () => {
    const key = gwendolynDevotionsQueries.list({search: '', status: 'all', page: 2, size: 25}).queryKey
    startsWith(key, queryKeys.gwendolynDevotions())
    startsWith(gwendolynDevotionsProvider.queryKey, queryKeys.gwendolynDevotions())
  })
})
