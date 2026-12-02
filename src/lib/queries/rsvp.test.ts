import {queryKeys} from '@/lib/query-keys'
import {describe, expect, it} from 'vitest'

import {rsvpQueries} from './rsvp'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('rsvpQueries', () => {
  it('give a list one cache entry whether the id is a number or a route param', () => {
    expect(rsvpQueries.detail(3).queryKey).toEqual(rsvpQueries.detail('3').queryKey)
    expect(rsvpQueries.context(3).queryKey).toEqual(rsvpQueries.context('3').queryKey)
    expect(rsvpQueries.nonEntries(3, 'a').queryKey).toEqual(rsvpQueries.nonEntries('3', 'a').queryKey)
  })

  it('keep active and archived lists under queryKeys.rsvpLists(), which invalidations use', () => {
    startsWith(rsvpQueries.lists(false).queryKey, queryKeys.rsvpLists())
    startsWith(rsvpQueries.lists(true).queryKey, queryKeys.rsvpLists())
    expect(queryKeys.rsvpLists()).toEqual(['rsvpLists'])
  })

  it('keep every search of the Add People picker under the list prefix', () => {
    startsWith(rsvpQueries.nonEntries(3, 'smith').queryKey, queryKeys.rsvpNonEntries(3))
    startsWith(rsvpQueries.nonEntries(3).queryKey, queryKeys.rsvpNonEntries('3'))
  })
})
