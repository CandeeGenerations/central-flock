import * as Sentry from '@sentry/node'
import {eq, sql} from 'drizzle-orm'
import {Router} from 'express'

import {db, schema} from '../db/index.js'
import {AI_MODEL_KEYS, DEFAULT_AI_MODEL_KEY, LEGACY_MODEL_TO_KEY} from '../lib/ai-models.js'
import {asyncHandler} from '../lib/route-helpers.js'
import {isSandbox} from '../lib/sandbox.js'
import {syncCalendarEvents} from '../services/calendar-sync.js'

export const settingsRouter = Router()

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

const existing = db.select().from(schema.settings).where(eq(schema.settings.key, 'defaultAiModel')).get()
if (existing && LEGACY_MODEL_TO_KEY[existing.value]) {
  db.update(schema.settings)
    .set({value: LEGACY_MODEL_TO_KEY[existing.value], updatedAt: sql`datetime('now')`})
    .where(eq(schema.settings.key, 'defaultAiModel'))
    .run()
}

// GET /api/settings - Get all settings
settingsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const rows = db.select().from(schema.settings).all()
    const result: Record<string, string> = {...DEFAULTS}
    for (const row of rows) {
      result[row.key] = row.value
    }
    res.json(result)
  }),
)

// POST /api/settings/test-webhook - Test the configured webhook URL
settingsRouter.post(
  '/test-webhook',
  asyncHandler(async (_req, res) => {
    if (isSandbox()) {
      res.status(409).json({error: 'Sandbox mode: webhooks are disabled in this copy of Central Flock'})
      return
    }
    const webhookUrl = getSetting('webhookUrl')
    if (!webhookUrl) {
      res.status(400).json({error: 'Webhook URL is not configured'})
      return
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          message: 'Test from Central Flock — your send-me-a-text webhook is working.',
        }),
      })

      if (!response.ok) {
        const text = await response.text()
        res.status(422).json({error: `Webhook returned ${response.status}: ${text}`})
        return
      }

      res.json({success: true})
    } catch (error) {
      res.status(422).json({error: error instanceof Error ? error.message : 'Webhook request failed'})
    }
  }),
)

// PUT /api/settings/:key - Upsert a setting
settingsRouter.put(
  '/:key',
  asyncHandler(async (req, res) => {
    const key = String(req.params.key)
    const {value} = req.body as {value: string}

    if (typeof value !== 'string') {
      res.status(400).json({error: 'value is required'})
      return
    }

    // Allow empty string for settings that support it
    if (
      !value &&
      key !== 'birthdayPreNotifyDays' &&
      key !== 'webhookUrl' &&
      key !== 'alertWebhookUrl' &&
      key !== 'anniversaryPreNotifyDays' &&
      key !== 'churchCalendarNames' &&
      key !== 'gwendolynPersonId'
    ) {
      res.status(400).json({error: 'value is required'})
      return
    }

    const allowed = VALID_VALUES[key]
    if (allowed && !allowed.includes(value)) {
      res.status(400).json({error: `Invalid value for ${key}. Must be one of: ${allowed.join(', ')}`})
      return
    }

    if ((key === 'birthdaySendTime' || key === 'anniversarySendTime') && !/^\d{2}:\d{2}$/.test(value)) {
      res.status(400).json({error: `${key} must be in HH:MM format`})
      return
    }

    if ((key === 'birthdayPreNotifyDays' || key === 'anniversaryPreNotifyDays') && value !== '') {
      const validDays = ['3', '7', '10']
      const parts = value.split(',')
      if (!parts.every((p) => validDays.includes(p.trim()))) {
        res.status(400).json({error: 'birthdayPreNotifyDays must be comma-separated values of 3, 7, 10'})
        return
      }
    }

    db.insert(schema.settings)
      .values({key, value})
      .onConflictDoUpdate({target: schema.settings.key, set: {value, updatedAt: sql`datetime('now')`}})
      .run()

    if (key === 'churchCalendarNames') {
      syncCalendarEvents().catch((err) => {
        console.error('[settings] Calendar sync after update failed:', err)
        Sentry.captureException(err, {tags: {source: 'settings-calendar-sync'}})
      })
    }

    res.json({key, value})
  }),
)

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
