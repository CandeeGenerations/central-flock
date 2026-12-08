import {musicScanKeys} from '@/lib/music-scan-api'
import {musicScheduleKeys} from '@/lib/music-schedule-api'
import {musicScansProvider} from '@/lib/search/providers/music-scans'
import {musicSchedulesProvider} from '@/lib/search/providers/music-schedules'
import {describe, expect, it} from 'vitest'

import {musicScanQueries} from './music-scans'
import {musicScheduleQueries} from './music-schedule'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('musicScheduleQueries', () => {
  it('give a week one cache entry whether the id is a number or a route param', () => {
    expect(musicScheduleQueries.detail(12).queryKey).toEqual(musicScheduleQueries.detail('12').queryKey)
    expect(musicScheduleQueries.detail('12').queryKey).toEqual(['music-schedules', 'detail', 12])
    expect(musicScheduleQueries.copySources(5).queryKey).toEqual(musicScheduleQueries.copySources('5').queryKey)
  })

  it('keep every music schedule read under musicScheduleKeys.all', () => {
    for (const q of [
      musicScheduleQueries.list(),
      musicScheduleQueries.list(2026),
      musicScheduleQueries.years(),
      musicScheduleQueries.detail(1),
      musicScheduleQueries.hymns('amazing'),
      musicScheduleQueries.copySources(1),
    ]) {
      startsWith(q.queryKey, musicScheduleKeys.all)
    }
  })

  it('keep every week list under musicScheduleKeys.lists, which a service save invalidates', () => {
    startsWith(musicScheduleQueries.list().queryKey, musicScheduleKeys.lists)
    startsWith(musicScheduleQueries.list(2026).queryKey, musicScheduleKeys.lists)
  })

  it('share the every-year list with the palette', () => {
    expect(musicSchedulesProvider.queryKey).toEqual(musicScheduleQueries.list().queryKey)
  })
})

describe('musicScanQueries', () => {
  it('give a scan one cache entry whether the id is a number or a route param', () => {
    expect(musicScanQueries.detail(4).queryKey).toEqual(musicScanQueries.detail('4').queryKey)
  })

  it('keep every scan read under musicScanKeys.all and share the list with the palette', () => {
    startsWith(musicScanQueries.list().queryKey, musicScanKeys.all)
    startsWith(musicScanQueries.detail(4).queryKey, musicScanKeys.all)
    expect(musicScansProvider.queryKey).toEqual(musicScanQueries.list().queryKey)
  })
})
