import * as Sentry from '@sentry/node'

import {reportAlert, unannouncedReports, writeReport} from './migration-guard.js'
import {sendAlert} from './notify-me.js'

/** Sends every pre-migration report not yet sent, oldest first. Runs in the background; never throws. */
export function announcePreMigrationReports(snapshotDir: string): void {
  let pending: ReturnType<typeof unannouncedReports>
  try {
    pending = unannouncedReports(snapshotDir)
  } catch (err) {
    console.error('Pre-migration reports could not be read:', err)
    Sentry.captureException(err, {tags: {source: 'migration-guard'}})
    return
  }
  void (async () => {
    for (const {folder, report} of pending) {
      try {
        if (await sendAlert(reportAlert(report))) writeReport(folder, {...report, announced: true})
      } catch (err) {
        console.error('Pre-migration report alert failed:', err)
      }
    }
  })()
}
