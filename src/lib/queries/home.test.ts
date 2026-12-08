import {queryKeys} from '@/lib/query-keys'
import {describe, expect, it} from 'vitest'

import {authQueries} from './auth'
import {homeQueries} from './home'
import {usageQueries} from './usage'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('homeQueries', () => {
  it('keep every chart range under queryKeys.statsOverTime', () => {
    startsWith(homeQueries.statsOverTime('2026-01-01', '2026-02-01').queryKey, queryKeys.statsOverTime)
    startsWith(homeQueries.statsOverTime().queryKey, queryKeys.statsOverTime)
    expect(homeQueries.statsOverTime('2026-01-01').queryKey).not.toEqual(
      homeQueries.statsOverTime('2026-01-01', '2026-02-01').queryKey,
    )
  })

  it('keep the home, stats and auth keys', () => {
    expect(homeQueries.home().queryKey).toEqual(['home'])
    expect(homeQueries.stats().queryKey).toEqual(['stats'])
    expect(authQueries.status().queryKey).toEqual(['auth-status'])
  })
})

describe('usageQueries', () => {
  it('keep recents and section scores under queryKeys.usage', () => {
    startsWith(usageQueries.recents().queryKey, queryKeys.usage)
    startsWith(usageQueries.sections().queryKey, queryKeys.usage)
    expect(usageQueries.recents().queryKey).not.toEqual(usageQueries.sections().queryKey)
  })
})
