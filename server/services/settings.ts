import * as Sentry from '@sentry/node'
import {eq, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {AI_MODEL_KEYS, DEFAULT_AI_MODEL_KEY, LEGACY_MODEL_TO_KEY} from '../lib/ai-models.js'
import {HttpError, badRequest} from '../lib/http-error.js'
import {isSandbox} from '../lib/sandbox.js'
import {syncCalendarEvents} from './calendar-sync.js'

// App settings (key → string). /api/settings (server/routes/settings.ts) and the Settings server
// functions (src/lib/server-fns/settings.functions.ts) both call these; getSetting and setSetting
// are re-exported from the route module, where the rest of the server imports them.

const DEFAULTS: Record<string, string> = {
  birthdaySendTime: '07:00',
  birthdayPreNotifyDays: '',
  webhookUrl: '',
  alertWebhookUrl: '',
  anniversarySendTime: '07:00',
  anniversaryPreNotifyDays: '',
  defaultAiModel: DEFAULT_AI_MODEL_KEY,
  gwendolynPersonId: '',
}

const VALID_VALUES: Record<string, string[]> = {
  defaultAiModel: [...AI_MODEL_KEYS],
}

// Settings that may be saved empty.
const MAY_BE_EMPTY = new Set([
  'birthdayPreNotifyDays',
  'webhookUrl',
  'alertWebhookUrl',
  'anniversaryPreNotifyDays',
  'churchCalendarNames',
  'gwendolynPersonId',
])

const existing = db.select().from(schema.settings).where(eq(schema.settings.key, 'defaultAiModel')).get()
if (existing && LEGACY_MODEL_TO_KEY[existing.value]) {
  db.update(schema.settings)
    .set({value: LEGACY_MODEL_TO_KEY[existing.value], updatedAt: sql`datetime('now')`})
    .where(eq(schema.settings.key, 'defaultAiModel'))
    .run()
}

export function getSetting(key: string): string {
  const row = db.select().from(schema.settings).where(eq(schema.settings.key, key)).get()
  return row?.value ?? DEFAULTS[key] ?? ''
}

export function setSetting(key: string, value: string): void {
  db.insert(schema.settings)
    .values({key, value})
    .onConflictDoUpdate({target: schema.settings.key, set: {value, updatedAt: sql`datetime('now')`}})
    .run()
}

/** GET /api/settings: every setting, defaults filled in. */
export function listSettings(): Record<string, string> {
  const rows = db.select().from(schema.settings).all()
  const result: Record<string, string> = {...DEFAULTS}
  for (const row of rows) {
    result[row.key] = row.value
  }
  return result
}

/** Why `value` can't be saved for `key`, or null when it can. */
export function settingValueProblem(key: string, value: unknown): string | null {
  if (typeof value !== 'string') return 'value is required'
  // Allow empty string for settings that support it
  if (!value && !MAY_BE_EMPTY.has(key)) return 'value is required'

  const allowed = VALID_VALUES[key]
  if (allowed && !allowed.includes(value)) return `Invalid value for ${key}. Must be one of: ${allowed.join(', ')}`

  if ((key === 'birthdaySendTime' || key === 'anniversarySendTime') && !/^\d{2}:\d{2}$/.test(value)) {
    return `${key} must be in HH:MM format`
  }

  if ((key === 'birthdayPreNotifyDays' || key === 'anniversaryPreNotifyDays') && value !== '') {
    const validDays = ['3', '7', '10']
    const parts = value.split(',')
    if (!parts.every((p) => validDays.includes(p.trim()))) {
      return 'birthdayPreNotifyDays must be comma-separated values of 3, 7, 10'
    }
  }
  return null
}

/** PUT /api/settings/:key: save one setting; a new calendar list starts a calendar sync. */
export function updateSetting(key: string, value: unknown): {key: string; value: string} {
  const problem = settingValueProblem(key, value)
  if (problem) throw badRequest(problem)
  const text = value as string

  setSetting(key, text)

  if (key === 'churchCalendarNames') {
    syncCalendarEvents().catch((err) => {
      console.error('[settings] Calendar sync after update failed:', err)
      Sentry.captureException(err, {tags: {source: 'settings-calendar-sync'}})
    })
  }

  return {key, value: text}
}

/**
 * POST /api/settings/test-webhook: send a test message to the send-me-a-text webhook. Checks
 * isSandbox() itself (docs/conventions/outbound-calls.md); a failed delivery answers 422.
 */
export async function testWebhook(): Promise<{success: boolean}> {
  if (isSandbox()) throw new HttpError(409, 'Sandbox mode: webhooks are disabled in this copy of Central Flock')
  const webhookUrl = getSetting('webhookUrl')
  if (!webhookUrl) throw badRequest('Webhook URL is not configured')

  let response: Response
  try {
    response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        message: 'Test from Central Flock — your send-me-a-text webhook is working.',
      }),
    })
  } catch (error) {
    throw new HttpError(422, error instanceof Error ? error.message : 'Webhook request failed')
  }

  if (!response.ok) {
    const text = await response.text().catch((error: unknown) => {
      throw new HttpError(422, error instanceof Error ? error.message : 'Webhook request failed')
    })
    throw new HttpError(422, `Webhook returned ${response.status}: ${text}`)
  }

  return {success: true}
}
