import {fetchNurserySchedule, fetchNurserySchedules, fetchNurseryWorkers, fetchServiceConfig} from '@/lib/nursery-api'
import {nurseryKeys} from '@/lib/nursery-query-keys'
import {queryOptions} from '@tanstack/react-query'

// One queryOptions factory per Nursery query (docs/conventions/data-loading.md). Keys come from
// nurseryKeys. A schedule detail shows worker names, so a worker change invalidates
// nurseryKeys.schedule() (every detail) as well as nurseryKeys.workers.

export const nurseryQueries = {
  workers: () =>
    queryOptions({
      queryKey: nurseryKeys.workers,
      queryFn: fetchNurseryWorkers,
    }),

  /** Workers needed per Service Time. */
  serviceConfig: () =>
    queryOptions({
      queryKey: nurseryKeys.serviceConfig,
      queryFn: fetchServiceConfig,
    }),

  /** Every month's schedule; the palette's Nursery index shares this entry. */
  schedules: () =>
    queryOptions({
      queryKey: nurseryKeys.schedules,
      queryFn: fetchNurserySchedules,
    }),

  /** One month's schedule with its assignments. The id may be a route param string or a number. */
  schedule: (id: number | string) =>
    queryOptions({
      queryKey: nurseryKeys.schedule(id),
      queryFn: () => fetchNurserySchedule(Number(id)),
    }),
}
