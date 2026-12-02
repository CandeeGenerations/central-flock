import {queryKeys} from '@/lib/query-keys'
import {describe, expect, it} from 'vitest'

import {eventsStoryQueries} from './events-story'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('eventsStoryQueries', () => {
  it('keep every Events Story read under queryKeys.eventsStory, which refresh() invalidates', () => {
    for (const q of [
      eventsStoryQueries.openRun(),
      eventsStoryQueries.runs(2, 10),
      eventsStoryQueries.weeks(),
      eventsStoryQueries.prepare('2026-11-30'),
      eventsStoryQueries.day('2026-12-02'),
    ]) {
      startsWith(q.queryKey, queryKeys.eventsStory)
    }
  })

  it('keep every page of past runs under queryKeys.eventsStoryRuns()', () => {
    startsWith(eventsStoryQueries.runs(3, 10).queryKey, queryKeys.eventsStoryRuns())
    expect(queryKeys.eventsStoryRuns()).toEqual(['events-story', 'runs'])
  })

  it('keep the prepare key unchanged and independent of the fresh callback', () => {
    expect(eventsStoryQueries.prepare('2026-11-30').queryKey).toEqual([
      'events-story',
      'prepare',
      '2026-11-30',
      'default',
    ])
    expect(eventsStoryQueries.prepare('w', '2026-12-04', {current: true}).queryKey).toEqual(
      eventsStoryQueries.prepare('w', '2026-12-04').queryKey,
    )
  })
})
