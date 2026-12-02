import {queryKeys} from '@/lib/query-keys'
import {describe, expect, it} from 'vitest'

import {attendanceQueries} from './attendance'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('attendanceQueries', () => {
  it('keep the Service Times key the music schedule screens share', () => {
    expect(attendanceQueries.serviceTimes(true).queryKey).toEqual(['serviceTimes', true])
    startsWith(attendanceQueries.serviceTimes(false).queryKey, queryKeys.serviceTimes())
  })

  it('give a record history one cache entry whether the id is a number or a string', () => {
    expect(attendanceQueries.recordHistory(4).queryKey).toEqual(attendanceQueries.recordHistory('4').queryKey)
    startsWith(attendanceQueries.recordHistory(4).queryKey, queryKeys.attendanceRecordHistory())
  })

  it('keep records, series and summaries under the prefixes a record save invalidates', () => {
    startsWith(attendanceQueries.records(null, '2026-01-01', '2026-12-31').queryKey, queryKeys.attendanceRecords())
    startsWith(attendanceQueries.records(2).queryKey, queryKeys.attendanceRecords())
    startsWith(attendanceQueries.series('total', 'all', '2026-01-01').queryKey, queryKeys.attendanceSeries())
    startsWith(attendanceQueries.summary('3').queryKey, queryKeys.attendanceSummary())
  })

  it('keep the key values used before the factories', () => {
    expect(attendanceQueries.records(null).queryKey).toEqual(['attendanceRecords', 'all', '', ''])
    expect(attendanceQueries.series('attendance', '2', 'a', 'b').queryKey).toEqual([
      'attendanceSeries',
      'attendance',
      '2',
      'a',
      'b',
    ])
    expect(attendanceQueries.recorders().queryKey).toEqual(['attendanceRecorders'])
  })
})
