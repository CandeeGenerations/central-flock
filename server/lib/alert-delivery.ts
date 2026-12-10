import {assertOutboundAllowed, isSandbox} from './sandbox.js'

// How alerts and send-me-a-text messages leave the app. Settings are read through `read` rather than
// imported, so code that must not load the app's database module (server/scripts/migrate-guarded.ts,
// which runs before the app starts) can deliver alerts too. The app itself uses the wrappers in
// server/services/notify-me.ts.

export type ReadSetting = (key: string) => string

export interface Alert {
  title: string
  text?: string
  level: 'success' | 'info' | 'warning' | 'error'
  link?: string
  fields?: {title: string; value: string | number; short?: boolean}[]
}

export const RETRY_DELAYS_MS = [60_000, 3 * 60_000, 6 * 60_000]

const SOURCE = 'Central Flock'
const ALERT_CHANNEL = 'n8n-alerts'
const LEVEL_COLORS: Record<Alert['level'], string> = {
  success: '#2EB67D',
  info: '#2D9CDB',
  warning: '#F2A900',
  error: '#FF0000',
}

/** Resolves true only when the webhook accepted the message; never throws. */
export async function deliverNotifyMeText(message: string, read: ReadSetting): Promise<boolean> {
  if (isSandbox()) {
    console.log('notify-me: sandbox mode, not sending:', message)
    return false
  }
  const url = read('webhookUrl')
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
 * Posts through the n8n "Send Mattermost Alert" workflow (`alertWebhookUrl`), retrying after each of
 * `retryDelaysMs`; then straight to the Mattermost hook (`mattermostFallbackUrl`, for when n8n is
 * down), then the send-me-a-text webhook. Never throws.
 */
export async function deliverAlert(
  alert: Alert,
  read: ReadSetting,
  retryDelaysMs: number[] = RETRY_DELAYS_MS,
): Promise<boolean> {
  if (isSandbox()) {
    console.log('notify-me: sandbox mode, not sending:', alert.title)
    return false
  }

  const alertUrl = read('alertWebhookUrl')
  if (alertUrl) {
    const body = {...alert, source: SOURCE}
    if (await postJson('alert webhook', alertUrl, body)) return true
    for (const delay of retryDelaysMs) {
      await new Promise((r) => setTimeout(r, delay))
      if (await postJson('alert webhook', alertUrl, body)) return true
    }
  } else {
    console.error('notify-me: alertWebhookUrl is not set; using the fallbacks')
  }

  const note = alertUrl
    ? 'n8n alert webhook unreachable — posted directly'
    : 'alertWebhookUrl not set — posted directly'
  const hookUrl = read('mattermostFallbackUrl')
  if (hookUrl && (await postJson('Mattermost hook', hookUrl, mattermostPost(alert, note)))) return true

  const text = [alert.title, alert.text, alert.link, '(Central Flock: Mattermost unreachable — texted instead)']
    .filter(Boolean)
    .join('\n')
  if (await deliverNotifyMeText(text, read)) return true
  console.error('notify-me: every alert channel failed; alert lost:', alert.title)
  return false
}

/** One attempt at the n8n alert webhook only. Resolves to null when posted, else what went wrong. */
export async function postAlertOnce(alert: Alert, read: ReadSetting): Promise<string | null> {
  assertOutboundAllowed('webhook', 'the Mattermost alert webhook')
  const url = read('alertWebhookUrl')
  if (!url) return 'Mattermost Alert Webhook URL is not set'
  const error = await postOnce(url, {...alert, source: SOURCE})
  return error && `Alert webhook ${error}`
}
