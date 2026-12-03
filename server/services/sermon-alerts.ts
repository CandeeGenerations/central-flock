import {desc, eq, isNotNull, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {type Alert, testAlertWebhook} from './notify-me.js'

const PUBLIC_URL = process.env.CENTRAL_FLOCK_PUBLIC_URL ?? 'https://flock.cgen.cc'

// Recording Name service codes → Service Time ids. Ids, not names: a Service Time can be renamed
// (docs/adr/0025). Weekdays are enforced by the pipeline before transcription.
export const SERVICE_CODES: Record<string, {serviceTimeId: number; label: string}> = {
  sunam: {serviceTimeId: 2, label: 'Sun AM'},
  sunpm: {serviceTimeId: 3, label: 'Sun PM'},
  wedpm: {serviceTimeId: 4, label: 'Wed PM'},
}

export function sermonLabel(serviceTimeId: number, serviceTimeName: string, sermonDate: string): string {
  const short = Object.values(SERVICE_CODES).find((s) => s.serviceTimeId === serviceTimeId)?.label
  const [, m, d] = sermonDate.split('-').map(Number)
  return `${short ?? serviceTimeName} ${m}/${d}`
}

export function sermonLink(sermonId: number): string {
  return `${PUBLIC_URL}/sermons/social/${sermonId}`
}

/** The success Outcome alert for a generated Sermon. */
export function sermonReadyAlert(sermonId: number, label: string): Alert {
  const sermon = db
    .select({bigIdea: schema.sermons.bigIdea})
    .from(schema.sermons)
    .where(eq(schema.sermons.id, sermonId))
    .get()
  const [{quotes}] = db
    .select({quotes: sql<number>`count(*)`})
    .from(schema.sermonSocialQuotes)
    .where(eq(schema.sermonSocialQuotes.sermonId, sermonId))
    .all()
  const [{reflections}] = db
    .select({reflections: sql<number>`count(*)`})
    .from(schema.sermonReflections)
    .where(eq(schema.sermonReflections.sermonId, sermonId))
    .all()
  return {
    title: `✅ ${label} sermon ready — ${quotes} quotes, ${reflections} reflections`,
    text: sermon?.bigIdea ? `**Big Idea:** ${sermon.bigIdea}` : undefined,
    level: 'success',
    link: sermonLink(sermonId),
    fields: [
      {title: 'Quotes', value: quotes},
      {title: 'Reflections', value: reflections},
    ],
  }
}

/**
 * A test of the success alert: the most recently generated Sermon's alert, marked as a test so
 * nobody acts on it. A generic sample when no Sermon has been generated yet.
 */
export function testSermonReadyAlert(): Alert {
  const latest = db
    .select({
      id: schema.sermons.id,
      serviceTimeId: schema.sermons.serviceTimeId,
      serviceTimeName: schema.serviceTimes.name,
      sermonDate: schema.sermons.sermonDate,
    })
    .from(schema.sermons)
    .innerJoin(schema.serviceTimes, eq(schema.serviceTimes.id, schema.sermons.serviceTimeId))
    .where(isNotNull(schema.sermons.generatedAt))
    .orderBy(desc(schema.sermons.generatedAt))
    .get()
  const alert: Alert = latest
    ? sermonReadyAlert(latest.id, sermonLabel(latest.serviceTimeId, latest.serviceTimeName, latest.sermonDate))
    : {title: '✅ Sample sermon ready — 0 quotes, 0 reflections', level: 'success'}
  return {
    ...alert,
    title: `🧪 Test: ${alert.title}`,
    text: [alert.text, '_Test alert from Central Flock Settings._'].filter(Boolean).join('\n\n'),
  }
}

/**
 * The Settings "Send Test Alert" button: post the test alert through the alert webhook once. A
 * failure is a 422 with what went wrong, so the toast shows it under either build.
 */
export async function sendTestSermonAlert(): Promise<{success: true}> {
  const error = await testAlertWebhook(testSermonReadyAlert())
  if (error) throw new HttpError(422, error)
  return {success: true}
}
