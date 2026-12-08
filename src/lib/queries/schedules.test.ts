import {schedulesKeys} from '@/lib/schedules-api'
import {fairBoothSchedulesProvider} from '@/lib/search/providers/fair-booth-schedules'
import {specialMusicSchedulesProvider} from '@/lib/search/providers/special-music-schedules'
import {describe, expect, it} from 'vitest'

import {schedulesQueries} from './schedules'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('schedulesQueries', () => {
  it('give a schedule one cache entry whether the id is a number or a route param', () => {
    expect(schedulesQueries.cells(3).queryKey).toEqual(schedulesQueries.cells('3').queryKey)
    expect(schedulesQueries.fairBooth(3).queryKey).toEqual(schedulesQueries.fairBooth('3').queryKey)
    expect(schedulesQueries.fairBoothReminders(3).queryKey).toEqual(schedulesQueries.fairBoothReminders('3').queryKey)
    expect(schedulesQueries.fairBoothReminderPreview(8).queryKey).toEqual(
      schedulesQueries.fairBoothReminderPreview('8').queryKey,
    )
  })

  it('keep the key values the screens used before the factories', () => {
    expect(schedulesQueries.cells('3').queryKey).toEqual(['schedules', 'cells', 3])
    expect(schedulesQueries.fairBooth('3').queryKey).toEqual(['schedules', 'fair-booth', 3])
    expect(schedulesQueries.list('special_music').queryKey).toEqual(['schedules', 'list', 'special_music'])
  })

  it('keep every Schedules read under schedulesKeys.all', () => {
    for (const q of [
      schedulesQueries.settings(),
      schedulesQueries.households(),
      schedulesQueries.list(),
      schedulesQueries.cells(1),
      schedulesQueries.fairBoothList(),
      schedulesQueries.fairBooth(1),
      schedulesQueries.fairBoothReminders(1),
      schedulesQueries.fairBoothReminderPreview(1),
    ]) {
      startsWith(q.queryKey, schedulesKeys.all)
    }
  })

  it("refresh a Fair Booth schedule's reminders when the schedule is invalidated", () => {
    startsWith(schedulesQueries.fairBoothReminders(4).queryKey, schedulesKeys.fairBooth(4))
  })

  it('share the list entries with the palette, so a create, rename or delete refreshes it', () => {
    expect(specialMusicSchedulesProvider.queryKey).toEqual(schedulesQueries.list('special_music').queryKey)
    expect(fairBoothSchedulesProvider.queryKey).toEqual(schedulesQueries.fairBoothList().queryKey)
  })
})
