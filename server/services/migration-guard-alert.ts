import * as Sentry from '@sentry/node'

import {type PreMigrationReport, unannouncedReport, writeReport} from './migration-guard.js'
import {type Alert, sendAlert} from './notify-me.js'

export function reportAlert(report: PreMigrationReport): Alert {
  const migrations = report.migrations.join(', ')
  if (report.error) {
    return {
      level: 'error',
      title: 'Migrations failed on deploy',
      text: `${report.error}. The database was copied first, to ${report.snapshot}. Railway keeps the previous deploy serving.`,
      fields: [{title: 'Migrations', value: migrations}],
    }
  }
  if (report.drops.length) {
    const lines = report.drops.map((d) => `• ${d.table}: ${d.before} → ${d.after ?? 'table gone'}`)
    return {
      level: 'warning',
      title: 'Migrations removed rows',
      text: `Check that this was intended. The copy from just before is ${report.snapshot}.\n${lines.join('\n')}`,
      fields: [{title: 'Migrations', value: migrations}],
    }
  }
  return {
    level: 'info',
    title: 'Migrations applied; row counts match',
    text: `The database was copied first, to ${report.snapshot}.`,
    fields: [{title: 'Migrations', value: migrations}],
  }
}

/** Sends the newest pre-migration report once. Runs in the background; never throws. */
export function announcePreMigrationReport(snapshotDir: string): void {
  let found: ReturnType<typeof unannouncedReport>
  try {
    found = unannouncedReport(snapshotDir)
  } catch (err) {
    console.error('Pre-migration report could not be read:', err)
    Sentry.captureException(err, {tags: {source: 'migration-guard'}})
    return
  }
  if (!found) return
  const {folder, report} = found
  sendAlert(reportAlert(report))
    .then((sent) => {
      if (sent) writeReport(folder, {...report, announced: true})
    })
    .catch((err) => console.error('Pre-migration report alert failed:', err))
}
