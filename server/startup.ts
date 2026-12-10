import {sqlite} from './db/index.js'
import {isSandbox} from './lib/sandbox.js'
import {assertSignInConfigured} from './lib/sign-in-config.js'
import {UPLOADS_DIR} from './lib/uploads.js'
import {startBirthdayScheduler} from './services/birthday-scheduler.js'
import {backfillRepeatRules} from './services/calendar-print-year-copy.js'
import {startCalendarSyncScheduler} from './services/calendar-sync.js'
import {startSnapshotScheduler} from './services/db-snapshot.js'
import {cleanupOrphanedScanImages} from './services/devotion-scan.js'
import {recoverInterruptedRuns} from './services/events-story/run.js'
import {startFairBoothReminderScheduler} from './services/fair-booth-reminders.js'
import {processSendJob} from './services/messages.js'
import {announcePreMigrationReports} from './services/migration-guard-alert.js'
import {startMusicScanCleanup} from './services/music-scan-cleanup.js'
import {startScheduler} from './services/scheduler.js'
import {startSpecialsScheduler} from './services/specials-scheduler.js'
import {recoverUngeneratedSermons} from './webhooks/sermons.js'

// The one server start-up hook (plans/tanstack-migration.md decision 15; docs/conventions/schedulers.md).
// Called once per process, before the server answers requests, by the Nitro plugin. Nothing else may
// start timers or boot-time work.
//
// - Boot tasks (idempotent migrations, backfills, recovery of interrupted runs) always run.
// - Background jobs (schedulers, the send queue, snapshots, cleanups, sermon recovery) are skipped in
//   a sandbox, which runs against a copy and must not send anything.
// - Outside a sandbox, it refuses to start without sign-in's settings (ADR 0046), so a missing
//   variable can never leave the app open; the process exits (startup-plugin.ts), the health check in
//   railway.json fails, and Railway keeps the previous deploy running.
// - A guard on globalThis makes a second call a no-op, so dev hot reload or a second importer of this
//   module can never start a second copy of the schedulers.

const STARTED = Symbol.for('central-flock.startup')
type GlobalWithFlag = typeof globalThis & {[STARTED]?: boolean}

export type StartupResult = 'started' | 'sandbox' | 'already-started'

export function runStartup(): StartupResult {
  const g = globalThis as GlobalWithFlag
  if (g[STARTED]) return 'already-started'
  assertSignInConfigured()
  g[STARTED] = true

  runBootTasks()

  if (isSandbox()) {
    console.log('Sandbox: background jobs disabled')
    return 'sandbox'
  }
  startBackgroundJobs()
  return 'started'
}

/** Test hook: forget that start-up ran. */
export function resetStartupForTest(): void {
  delete (globalThis as GlobalWithFlag)[STARTED]
}

function runBootTasks(): void {
  // Idempotent boot-time migration: rename devotionAiModel → defaultAiModel
  sqlite
    .prepare(
      `UPDATE settings SET key='defaultAiModel' WHERE key='devotionAiModel' AND NOT EXISTS (SELECT 1 FROM settings WHERE key='defaultAiModel')`,
    )
    .run()
  sqlite.prepare(`DELETE FROM settings WHERE key='devotionAiModel'`).run()

  // Idempotent boot-time migration: rewrite stored upload URLs from /data/<subdir>/ → /uploads/<subdir>/
  // (one-time path-prefix flip introduced when uploads moved under UPLOADS_DIR; safe to re-run)
  sqlite
    .prepare(
      `UPDATE scan_drafts SET image_path = '/uploads/' || substr(image_path, length('/data/') + 1) WHERE image_path LIKE '/data/%'`,
    )
    .run()
  sqlite
    .prepare(
      `UPDATE nursery_settings SET value = '/uploads/' || substr(value, length('/data/') + 1) WHERE key = 'logoPath' AND value LIKE '/data/%'`,
    )
    .run()

  // Idempotent boot-time backfill: guess a Repeat Rule for every Calendar Print Event that predates
  // Repeat Rules. Recorded as one History Change so it can be undone (docs/adr/0040, 0041).
  try {
    const guessed = backfillRepeatRules()
    if (guessed) console.log(`Calendar Print: guessed Repeat Rules for ${guessed} Events`)
  } catch (err) {
    console.error('Calendar Print Repeat Rule backfill failed:', err)
  }

  // A Story Run left mid-step by a restart can never finish; mark it failed so it can be retried.
  try {
    const interrupted = recoverInterruptedRuns()
    if (interrupted) console.log(`Events Story: marked ${interrupted} interrupted run(s) failed`)
  } catch (err) {
    console.error('Events Story run recovery failed:', err)
  }
}

function startBackgroundJobs(): void {
  startScheduler(processSendJob)
  startBirthdayScheduler()
  startFairBoothReminderScheduler(processSendJob)
  startCalendarSyncScheduler()
  startSpecialsScheduler()
  cleanupOrphanedScanImages()
  startMusicScanCleanup()
  if (process.env.SNAPSHOT_DIR) {
    startSnapshotScheduler(sqlite, process.env.SNAPSHOT_DIR, UPLOADS_DIR)
    announcePreMigrationReports(process.env.SNAPSHOT_DIR)
  }
  recoverUngeneratedSermons().catch((err) => console.error('[sermons-webhook] boot recovery failed:', err))
}
