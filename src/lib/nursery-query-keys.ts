export const nurseryKeys = {
  workers: ['nursery-workers'] as const,
  serviceConfig: ['nursery-service-config'] as const,
  settings: ['nursery-settings'] as const,
  schedules: ['nursery-schedules'] as const,
  /** One month's schedule; with no id, the prefix of every schedule detail. */
  schedule: (id?: number | string) => {
    if (id !== undefined) return ['nursery-schedule', Number(id)] as const
    return ['nursery-schedule'] as const
  },
}
