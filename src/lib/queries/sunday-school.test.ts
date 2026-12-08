import {queryKeys} from '@/lib/query-keys'
import {sundaySchoolRollKeys} from '@/lib/sunday-school-roll-api'
import {describe, expect, it} from 'vitest'

import {sundaySchoolRollQueries, sundaySchoolStatsQueries} from './sunday-school'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('sundaySchoolRollQueries', () => {
  it('give a roll one cache entry whether the id is a number or a route param', () => {
    expect(sundaySchoolRollQueries.detail(7).queryKey).toEqual(sundaySchoolRollQueries.detail('7').queryKey)
    expect(sundaySchoolRollQueries.detail('7').queryKey).toEqual(['sunday-school-rolls', 'detail', 7])
  })

  it('keep the list (shared with the command palette) and details under sundaySchoolRollKeys.all', () => {
    startsWith(sundaySchoolRollQueries.list().queryKey, sundaySchoolRollKeys.all)
    startsWith(sundaySchoolRollQueries.detail(1).queryKey, sundaySchoolRollKeys.all)
  })
})

describe('sundaySchoolStatsQueries', () => {
  it('keep every variant under the prefix a count or department save invalidates', () => {
    startsWith(sundaySchoolStatsQueries.departments(true).queryKey, queryKeys.sundaySchoolDepartments())
    startsWith(sundaySchoolStatsQueries.grid(2026, 4).queryKey, queryKeys.sundaySchoolGrid())
    startsWith(sundaySchoolStatsQueries.series('total', 'all').queryKey, queryKeys.sundaySchoolSeries())
    startsWith(sundaySchoolStatsQueries.summary('all').queryKey, queryKeys.sundaySchoolSummary())
    expect(sundaySchoolStatsQueries.years().queryKey).toEqual(queryKeys.sundaySchoolYears)
  })

  it('keep the key values used before the factories', () => {
    expect(sundaySchoolStatsQueries.grid(2026, 4).queryKey).toEqual(['sundaySchoolGrid', 2026, 4])
    expect(sundaySchoolStatsQueries.departments(true).queryKey).toEqual(['sundaySchoolDepartments', true])
  })
})
