import {
  type ScheduleType,
  fetchFairBoothReminderPreview,
  fetchFairBoothReminders,
  fetchFairBoothSchedule,
  fetchFairBoothSchedules,
  fetchHouseholds,
  fetchSchedules,
  fetchSchedulesSettings,
  fetchSpecialMusicCells,
  schedulesKeys,
} from '@/lib/schedules-api'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Schedules query (docs/conventions/data-loading.md): settings,
// households, Special Music schedules and Fair Booth schedules. Spread it into useQuery and add
// screen-specific options there. Every key comes from schedulesKeys and starts with 'schedules'.

export const schedulesQueries = {
  /** The Schedules settings every schedule screen and print layout reads. */
  settings: () =>
    queryOptions({
      queryKey: schedulesKeys.settings,
      queryFn: fetchSchedulesSettings,
    }),

  households: () =>
    queryOptions({
      queryKey: schedulesKeys.households,
      queryFn: fetchHouseholds,
    }),

  /** Schedules of one type (or every type). The palette's Special Music index reads `list('special_music')`. */
  list: (type?: ScheduleType) =>
    queryOptions({
      queryKey: schedulesKeys.list(type),
      queryFn: () => fetchSchedules(type),
    }),

  /** A Special Music schedule with its cells and double bookings. */
  cells: (scheduleId: number | string) =>
    queryOptions({
      queryKey: schedulesKeys.cells(scheduleId),
      queryFn: () => fetchSpecialMusicCells(Number(scheduleId)),
    }),

  /** Fair Booth schedules with signup counts; the palette's Fair Booth index shares this entry. */
  fairBoothList: () =>
    queryOptions({
      queryKey: schedulesKeys.fairBoothList,
      queryFn: fetchFairBoothSchedules,
    }),

  fairBooth: (scheduleId: number | string) =>
    queryOptions({
      queryKey: schedulesKeys.fairBooth(scheduleId),
      queryFn: () => fetchFairBoothSchedule(Number(scheduleId)),
    }),

  fairBoothReminders: (scheduleId: number | string) =>
    queryOptions({
      queryKey: schedulesKeys.fairBoothReminders(scheduleId),
      queryFn: () => fetchFairBoothReminders(Number(scheduleId)),
    }),

  fairBoothReminderPreview: (runId: number | string) =>
    queryOptions({
      queryKey: schedulesKeys.fairBoothReminderPreview(runId),
      queryFn: () => fetchFairBoothReminderPreview(Number(runId)),
    }),
}
