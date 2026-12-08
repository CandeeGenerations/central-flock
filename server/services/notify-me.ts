import {assertOutboundAllowed, isSandbox} from '../lib/sandbox.js'
import {getSetting} from '../services/settings.js'

/** Resolves true only when the webhook accepted the message; never throws. */
export async function sendNotifyMeText(message: string): Promise<boolean> {
  if (isSandbox()) {
    console.log('notify-me: sandbox mode, not sending:', message)
    return false
  }
  const url = getSetting('webhookUrl')
  if (!url) {
    console.log('notify-me: webhookUrl not set, skipping')
    return false
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({message}),
    })
    if (!res.ok) {
      console.error(`notify-me: webhook returned ${res.status}: ${(await res.text()).slice(0, 200)}`)
      return false
    }
    return true
  } catch (err) {
    console.error('notify-me: webhook failed', err)
    return false
  }
}

const RETRY_DELAYS_MS = [60_000, 3 * 60_000, 6 * 60_000]

export interface Alert {
  title: string
  text?: string
  level: 'success' | 'info' | 'warning' | 'error'
  link?: string
  fields?: {title: string; value: string | number; short?: boolean}[]
}

const SOURCE = 'Central Flock'
const ALERT_CHANNEL = 'n8n-alerts'
const LEVEL_COLORS: Record<Alert['level'], string> = {
  success: '#2EB67D',
  info: '#2D9CDB',
  warning: '#F2A900',
  error: '#FF0000',
}

/** One POST; resolves to null on a 2xx, otherwise to what went wrong. Never throws. */
async function postOnce(url: string, body: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) return `returned ${res.status}: ${(await res.text()).slice(0, 200)}`
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function postJson(label: string, url: string, body: unknown): Promise<boolean> {
  const error = await postOnce(url, body)
  if (error) console.error(`notify-me: ${label} ${error}`)
  return error === null
}

/** The same post the n8n workflow builds, for sending straight to the Mattermost hook. */
function mattermostPost(alert: Alert, note: string): unknown {
  return {
    channel: ALERT_CHANNEL,
    username: SOURCE,
    attachments: [
      {
        fallback: alert.title,
        color: LEVEL_COLORS[alert.level],
        author_name: SOURCE,
        title: alert.title,
        title_link: alert.link,
        text: [alert.text, `_${note}_`].filter(Boolean).join('\n\n'),
        fields: alert.fields?.map((f) => ({title: f.title, value: String(f.value), short: f.short ?? true})),
      },
    ],
  }
}

/**
 * For alerts that must not be lost (the sermon pipeline's Outcome): post through the n8n
 * "Send Mattermost Alert" workflow (`alertWebhookUrl`), which answers only after Mattermost
 * accepted it. Retried for ~10 minutes; then straight to the Mattermost hook
 * (`mattermostFallbackUrl`, for when n8n is down), then the send-me-a-text webhook. Run it in the
 * background — it can take minutes. Never throws.
 */
export async function sendAlert(alert: Alert): Promise<boolean> {
  if (isSandbox()) {
    console.log('notify-me: sandbox mode, not sending:', alert.title)
    return false
  }

  const alertUrl = getSetting('alertWebhookUrl')
  if (alertUrl) {
    const body = {...alert, source: SOURCE}
    if (await postJson('alert webhook', alertUrl, body)) return true
    for (const delay of RETRY_DELAYS_MS) {
      await new Promise((r) => setTimeout(r, delay))
      if (await postJson('alert webhook', alertUrl, body)) return true
    }
  } else {
    console.error('notify-me: alertWebhookUrl is not set; using the fallbacks')
  }

  const note = alertUrl
    ? 'n8n alert webhook unreachable — posted directly'
    : 'alertWebhookUrl not set — posted directly'
  const hookUrl = getSetting('mattermostFallbackUrl')
  if (hookUrl && (await postJson('Mattermost hook', hookUrl, mattermostPost(alert, note)))) return true

  const text = [alert.title, alert.text, alert.link, '(Central Flock: Mattermost unreachable — texted instead)']
    .filter(Boolean)
    .join('\n')
  if (await sendNotifyMeText(text)) return true
  console.error('notify-me: every alert channel failed; alert lost:', alert.title)
  return false
}

/**
 * For the Settings test button: one attempt at the n8n alert webhook only, so a broken setting
 * shows as an error instead of being hidden by the fallbacks. Resolves to null when it was posted,
 * otherwise to what went wrong.
 */
export async function testAlertWebhook(alert: Alert): Promise<string | null> {
  assertOutboundAllowed('webhook', 'the Mattermost alert webhook')
  const url = getSetting('alertWebhookUrl')
  if (!url) return 'Mattermost Alert Webhook URL is not set'
  const error = await postOnce(url, {...alert, source: SOURCE})
  return error && `Alert webhook ${error}`
}
