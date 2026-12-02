import {
  fetchEventsStoryDay,
  fetchEventsStoryRuns,
  fetchEventsStoryWeeks,
  fetchOpenEventsStoryRun,
  prepareEventsStory,
} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Events Story query (docs/conventions/data-loading.md). Spread it
// into useQuery and add screen-specific options there. Every key starts with queryKeys.eventsStory,
// so invalidating that refreshes the open run, past runs, weeks, preparation and days.

export const eventsStoryQueries = {
  /** The run in progress, or null. */
  openRun: () =>
    queryOptions({
      queryKey: queryKeys.eventsStoryOpenRun,
      queryFn: fetchOpenEventsStoryRun,
    }),

  /** Past runs, one page. */
  runs: (page: number, pageSize: number) =>
    queryOptions({
      queryKey: queryKeys.eventsStoryRuns(page, pageSize),
      queryFn: () => fetchEventsStoryRuns(page, pageSize),
    }),

  weeks: () =>
    queryOptions({
      queryKey: queryKeys.eventsStoryWeeks,
      queryFn: fetchEventsStoryWeeks,
    }),

  /**
   * The events and Connections check for a week (or, when resuming a run, its post date).
   * `fresh` is read and reset at fetch time: when true, the server re-checks the Connections
   * instead of reusing its recent check ("Check again"). It is not part of the key.
   */
  prepare: (week: string, postDate?: string, fresh?: {current: boolean}) =>
    queryOptions({
      queryKey: queryKeys.eventsStoryPrepareFor(week, postDate),
      queryFn: () => {
        const opts = postDate ? {date: postDate} : {week}
        const recheck = fresh?.current ?? false
        if (fresh) fresh.current = false
        return prepareEventsStory({...opts, fresh: recheck})
      },
    }),

  /** The events on one date, when the post date is moved off the prepared one. */
  day: (date: string) =>
    queryOptions({
      queryKey: queryKeys.eventsStoryDay(date),
      queryFn: () => fetchEventsStoryDay(date),
    }),
}
