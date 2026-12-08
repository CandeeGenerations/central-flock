import {workersNotesProvider} from '@/lib/search/providers/workers-notes'
import {workersNotesKeys} from '@/lib/workers-notes-api'
import {describe, expect, it} from 'vitest'

import {workersNotesQueries} from './workers-notes'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('workersNotesQueries', () => {
  it('give an edition one cache entry whether the id is a number or a route param', () => {
    expect(workersNotesQueries.detail(2).queryKey).toEqual(workersNotesQueries.detail('2').queryKey)
    expect(workersNotesQueries.detail('2').queryKey).toEqual(['workers-notes', 'detail', 2])
  })

  it("keep every Workers' Notes read under workersNotesKeys.all", () => {
    for (const q of [
      workersNotesQueries.list(),
      workersNotesQueries.detail(2),
      workersNotesQueries.themes(),
      workersNotesQueries.stories(),
      workersNotesQueries.hymns('x'),
    ]) {
      startsWith(q.queryKey, workersNotesKeys.all)
    }
  })

  it('share the editions list with the palette', () => {
    expect(workersNotesProvider.queryKey).toEqual(workersNotesQueries.list().queryKey)
  })
})
