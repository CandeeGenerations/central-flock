import {describe, expect, it} from 'vitest'

import {HttpError} from '../lib/http-error.js'
import {suggestionInput} from './hymns.js'
import {paging} from './quotes.js'
import {curationUpdates, sermonListPaging, speakerName} from './sermons.js'

describe('sermons', () => {
  it('names the speaker, or Unknown', () => {
    expect(speakerName('John', 'Smith')).toBe('John Smith')
    expect(speakerName(null, null)).toBe('Unknown')
  })

  it('reads the list query as the route did', () => {
    expect(sermonListPaging({})).toEqual({page: 1, pageSize: 25, q: '', series: ''})
    expect(sermonListPaging({page: '0', pageSize: '500', q: ' grace ', series: 'Romans'})).toEqual({
      page: 1,
      pageSize: 100,
      q: 'grace',
      series: 'Romans',
    })
  })

  it('builds a curation update and refuses an empty one', () => {
    expect(curationUpdates('  edited  ', true, undefined)).toEqual({edited: 'edited', used: true})
    expect(curationUpdates('   ', undefined, false)).toEqual({edited: null, favorite: false})
    expect(curationUpdates(null, undefined, undefined)).toEqual({edited: null})
    expect(() => curationUpdates(undefined, 'yes', undefined)).toThrow('Nothing to update')
  })
})

describe('quotes paging', () => {
  it('clamps page and pageSize', () => {
    expect(paging({}, 20)).toEqual({page: 1, pageSize: 20})
    expect(paging({page: '3', pageSize: '1000'}, 20)).toEqual({page: 3, pageSize: 100})
  })

  it('falls back to the defaults for a page or pageSize that is not a number', () => {
    expect(paging({page: 'abc', pageSize: 'x'}, 20)).toEqual({page: 1, pageSize: 20})
    expect(sermonListPaging({page: 'abc', pageSize: 'x'})).toMatchObject({page: 1, pageSize: 25})
  })
})

describe('hymns suggestionInput', () => {
  const body = {title: ' T ', scriptureText: 'John 3:16', theme: 'Love', audience: 'All'}

  it('trims the fields and defaults the hymnal filter', () => {
    expect(suggestionInput(body)).toEqual({...body, title: 'T', hymnalFilter: 'both'})
  })

  it('answers missing fields and a bad filter with a 400', () => {
    expect(() => suggestionInput({...body, theme: ' '})).toThrow(HttpError)
    expect(() => suggestionInput({...body, hymnalFilter: 'red' as never})).toThrow(
      'hymnalFilter must be burgundy, silver, or both',
    )
  })
})
