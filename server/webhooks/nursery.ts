import {isIsoDate, loadNurseryDay, nextSunday} from '../services/nursery-day.js'
import {type WebhookResult, webhookResult} from './result.js'

// Read-only Nursery schedule for cgen-api's /api/nursery/day (the reminder bot). Behind the
// shared internal secret like every /webhooks/* route.

// GET /webhooks/nursery/day?date=YYYY-MM-DD — defaults to the coming Sunday (Eastern).
// `date` is undefined unless the query gave it exactly once, as Express's query parser had it.
export function getNurseryDay(input: {date: string | undefined}): WebhookResult {
  const raw = typeof input.date === 'string' ? input.date.trim() : ''
  if (raw && !isIsoDate(raw)) return webhookResult(400, {error: 'date must be YYYY-MM-DD'})
  return webhookResult(200, loadNurseryDay(raw || nextSunday(new Date())))
}
