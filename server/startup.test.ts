import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

import {resetStartupForTest, runStartup} from './startup.js'

const {calls, record} = vi.hoisted(() => {
  const calls: string[] = []
  const record = (name: string) => () => {
    calls.push(name)
  }
  return {calls, record}
})

vi.mock('./db/index.js', () => ({sqlite: {prepare: () => ({run: () => undefined})}}))
vi.mock('./lib/uploads.js', () => ({UPLOADS_DIR: '/tmp/uploads'}))
vi.mock('./services/devotion-scan.js', () => ({cleanupOrphanedScanImages: record('cleanupOrphanedScanImages')}))
vi.mock('./services/messages.js', () => ({processSendJob: () => undefined}))
vi.mock('./webhooks/sermons.js', () => ({
  recoverUngeneratedSermons: () => {
    calls.push('recoverUngeneratedSermons')
    return Promise.resolve()
  },
}))
vi.mock('./services/birthday-scheduler.js', () => ({startBirthdayScheduler: record('startBirthdayScheduler')}))
vi.mock('./services/calendar-print-year-copy.js', () => ({
  backfillRepeatRules: () => {
    calls.push('backfillRepeatRules')
    return 0
  },
}))
vi.mock('./services/calendar-sync.js', () => ({startCalendarSyncScheduler: record('startCalendarSyncScheduler')}))
vi.mock('./services/db-snapshot.js', () => ({startSnapshotScheduler: record('startSnapshotScheduler')}))
vi.mock('./services/migration-guard-alert.js', () => ({
  announcePreMigrationReports: record('announcePreMigrationReports'),
}))
vi.mock('./services/events-story/run.js', () => ({
  recoverInterruptedRuns: () => {
    calls.push('recoverInterruptedRuns')
    return 0
  },
}))
vi.mock('./services/fair-booth-reminders.js', () => ({
  startFairBoothReminderScheduler: record('startFairBoothReminderScheduler'),
}))
vi.mock('./services/music-scan-cleanup.js', () => ({startMusicScanCleanup: record('startMusicScanCleanup')}))
vi.mock('./services/scheduler.js', () => ({startScheduler: record('startScheduler')}))
vi.mock('./services/specials-scheduler.js', () => ({startSpecialsScheduler: record('startSpecialsScheduler')}))

const BACKGROUND = [
  'startScheduler',
  'startBirthdayScheduler',
  'startFairBoothReminderScheduler',
  'startCalendarSyncScheduler',
  'startSpecialsScheduler',
  'cleanupOrphanedScanImages',
  'startMusicScanCleanup',
  'recoverUngeneratedSermons',
]

describe('runStartup', () => {
  beforeEach(() => {
    calls.length = 0
    resetStartupForTest()
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('runs boot tasks and starts every background job outside a sandbox', () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '')
    vi.stubEnv('RAILWAY_ENVIRONMENT_NAME', '')
    expect(runStartup()).toBe('started')
    expect(calls).toContain('backfillRepeatRules')
    expect(calls).toContain('recoverInterruptedRuns')
    for (const job of BACKGROUND) expect(calls).toContain(job)
  })

  it('runs boot tasks but no background jobs in a sandbox', () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '1')
    expect(runStartup()).toBe('sandbox')
    expect(calls).toContain('recoverInterruptedRuns')
    for (const job of BACKGROUND) expect(calls).not.toContain(job)
  })

  it('does nothing the second time, so nothing starts twice', () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '')
    vi.stubEnv('RAILWAY_ENVIRONMENT_NAME', '')
    expect(runStartup()).toBe('started')
    const first = calls.length
    expect(runStartup()).toBe('already-started')
    expect(calls.length).toBe(first)
  })

  it('refuses to start in production without sign-in settings, before any work (ADR 0046)', () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '')
    vi.stubEnv('RAILWAY_ENVIRONMENT_NAME', '')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('OWNER_EMAIL', '')
    expect(() => runStartup()).toThrow(/Sign-in is not configured/)
    expect(calls).toEqual([])
  })

  it('starts the snapshot scheduler and announces the pre-migration report only when SNAPSHOT_DIR is set', () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '')
    vi.stubEnv('RAILWAY_ENVIRONMENT_NAME', '')
    vi.stubEnv('SNAPSHOT_DIR', '/data/backups')
    runStartup()
    expect(calls).toContain('startSnapshotScheduler')
    expect(calls).toContain('announcePreMigrationReports')
  })
})
