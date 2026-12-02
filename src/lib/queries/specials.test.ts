import {queryKeys} from '@/lib/query-keys'
import {hymnsProvider} from '@/lib/search/providers/hymns'
import {specialsProvider} from '@/lib/search/providers/specials'
import {describe, expect, it} from 'vitest'

import {specialsQueries} from './specials'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('specialsQueries', () => {
  it('give a special one cache entry whether the id is a number or a route param', () => {
    expect(specialsQueries.detail(9).queryKey).toEqual(specialsQueries.detail('9').queryKey)
    expect(specialsQueries.byPerson(4).queryKey).toEqual(specialsQueries.byPerson('4').queryKey)
    expect(specialsQueries.hymn(12).queryKey).toEqual(specialsQueries.hymn('12').queryKey)
  })

  it('keep every Specials read under queryKeys.specials, so a save refreshes all of them', () => {
    startsWith(specialsQueries.list().queryKey, queryKeys.specials)
    startsWith(specialsQueries.list({q: 'x'}).queryKey, queryKeys.specials)
    startsWith(specialsQueries.detail(9).queryKey, queryKeys.specials)
    startsWith(specialsQueries.byPerson(4).queryKey, queryKeys.specials)
    startsWith(specialsQueries.repeatWarnings({songTitle: 'x'}).queryKey, queryKeys.specials)
    startsWith(specialsProvider.queryKey, queryKeys.specials)
  })

  it('keep lists and person cards under the prefixes the delete invalidates', () => {
    startsWith(specialsQueries.list({q: 'x'}).queryKey, queryKeys.specialsList())
    startsWith(specialsQueries.byPerson(4).queryKey, queryKeys.specialsByPerson())
  })

  it('share one cache entry between the song picker, the palette and the unfiltered list page', () => {
    expect(specialsProvider.queryKey).toEqual(specialsQueries.list().queryKey)
    expect(specialsQueries.list({}).queryKey).toEqual(specialsQueries.list().queryKey)
  })

  it('share the song picker hymns with the palette hymns index', () => {
    expect(hymnsProvider.queryKey).toEqual(specialsQueries.allHymns().queryKey)
  })

  it('keep the song picker hymns under the hymns prefix', () => {
    startsWith(specialsQueries.allHymns().queryKey, ['hymns'])
    startsWith(specialsQueries.hymn(1).queryKey, ['hymns'])
  })
})
