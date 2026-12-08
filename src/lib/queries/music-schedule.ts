import {
  fetchCopySources,
  fetchMusicWeek,
  fetchMusicWeekYears,
  fetchMusicWeeks,
  musicScheduleKeys,
  searchMusicHymns,
} from '@/lib/music-schedule-api'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per music schedule query (docs/conventions/data-loading.md). Every key
// comes from musicScheduleKeys and starts with musicScheduleKeys.all, so invalidating that after a
// change refreshes lists, weeks, copy sources and the palette's index.

export const musicScheduleQueries = {
  /** Week summaries, optionally for one year. `list()` (every year) is shared with the palette. */
  list: (year?: number) =>
    queryOptions({
      queryKey: musicScheduleKeys.list(year),
      queryFn: () => fetchMusicWeeks(year),
    }),

  years: () =>
    queryOptions({
      queryKey: musicScheduleKeys.years,
      queryFn: fetchMusicWeekYears,
    }),

  /** One week with its services. The id may be a route param string or a number. */
  detail: (weekId: number | string) =>
    queryOptions({
      queryKey: musicScheduleKeys.detail(weekId),
      queryFn: () => fetchMusicWeek(Number(weekId)),
    }),

  /** Hymn search for the song input. */
  hymns: (q: string) =>
    queryOptions({
      queryKey: musicScheduleKeys.hymns(q),
      queryFn: () => searchMusicHymns(q),
    }),

  /** Services whose order can be copied into this one. */
  copySources: (excludeServiceId: number | string) =>
    queryOptions({
      queryKey: musicScheduleKeys.copySources(excludeServiceId),
      queryFn: () => fetchCopySources(Number(excludeServiceId)),
    }),
}
