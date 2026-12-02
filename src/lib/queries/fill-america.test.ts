import {queryKeys} from '@/lib/query-keys'
import {QueryClient} from '@tanstack/react-query'
import {describe, expect, it} from 'vitest'

import {fillAmericaQueries, invalidateFillAmericaTotals} from './fill-america'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('fillAmericaQueries', () => {
  it('give a campaign one cache entry whether the id is a number or a route param', () => {
    expect(fillAmericaQueries.campaign(5).queryKey).toEqual(fillAmericaQueries.campaign('5').queryKey)
    startsWith(fillAmericaQueries.campaign(5).queryKey, queryKeys.fillAmericaCampaign())
  })

  it('keep households and dashboard reads under their prefixes', () => {
    startsWith(fillAmericaQueries.households(false).queryKey, queryKeys.fillAmericaHouseholds())
    startsWith(fillAmericaQueries.households(true).queryKey, queryKeys.fillAmericaHouseholds())
    startsWith(fillAmericaQueries.series('tracts', 'all', 'all').queryKey, queryKeys.fillAmericaSeries())
    startsWith(fillAmericaQueries.summary('all').queryKey, queryKeys.fillAmericaSummary())
    startsWith(fillAmericaQueries.householdBoard('all').queryKey, queryKeys.fillAmericaLeaderboard())
    startsWith(fillAmericaQueries.effortBoard('fall').queryKey, queryKeys.fillAmericaLeaderboard())
    expect(fillAmericaQueries.householdBoard('all').queryKey).not.toEqual(
      fillAmericaQueries.effortBoard('all').queryKey,
    )
  })

  it('invalidate every campaign-derived read after a write, and leave households alone', async () => {
    const qc = new QueryClient()
    const reads = [
      fillAmericaQueries.campaigns(),
      fillAmericaQueries.campaign('5'),
      fillAmericaQueries.series('tracts', 'all', 'all', '2020-01-01', '2026-12-31'),
      fillAmericaQueries.summary('3'),
      fillAmericaQueries.householdBoard('all'),
      fillAmericaQueries.effortBoard('all'),
    ]
    for (const q of reads) qc.setQueryData(q.queryKey, {} as never)
    qc.setQueryData(fillAmericaQueries.households(true).queryKey, [])

    await invalidateFillAmericaTotals(qc)

    for (const q of reads) expect(qc.getQueryState(q.queryKey)?.isInvalidated).toBe(true)
    expect(qc.getQueryState(fillAmericaQueries.households(true).queryKey)?.isInvalidated).toBe(false)
  })
})
