import {queryKeys} from '@/lib/query-keys'
import {describe, expect, it} from 'vitest'

import {groupsQueries} from './groups'
import {peopleQueries} from './people'

describe('query factories', () => {
  it('give a person one cache entry whether the id is a number or a route param', () => {
    expect(peopleQueries.detail(5).queryKey).toEqual(peopleQueries.detail('5').queryKey)
    expect(peopleQueries.detail(5).queryKey).toEqual(queryKeys.person(5))
  })

  it('give a group one cache entry whether the id is a number or a route param', () => {
    expect(groupsQueries.detail(7).queryKey).toEqual(groupsQueries.detail('7').queryKey)
    expect(groupsQueries.nonMembers(7, 'a').queryKey).toEqual(groupsQueries.nonMembers('7', 'a').queryKey)
  })

  it('keep every people list and search under queryKeys.people, so invalidating it covers them', () => {
    const key = peopleQueries.list({search: 'x', limit: 20, isPreacher: '1'}).queryKey
    expect(key.slice(0, queryKeys.people.length)).toEqual([...queryKeys.people])
  })
})

describe('prefix keys for invalidating a whole family', () => {
  it('queryKeys.person() covers every person detail', () => {
    const prefix = queryKeys.person()
    expect(peopleQueries.detail(5).queryKey.slice(0, prefix.length)).toEqual([...prefix])
  })

  it('queryKeys.nonMembers() covers every group and search', () => {
    const prefix = queryKeys.nonMembers()
    expect(groupsQueries.nonMembers(7, 'a').queryKey.slice(0, prefix.length)).toEqual([...prefix])
  })
})
