import {type Alert, deliverAlert, deliverNotifyMeText, postAlertOnce} from '../lib/alert-delivery.js'
import {getSetting} from '../services/settings.js'

export type {Alert}

/** Resolves true only when the webhook accepted the message; never throws. */
export function sendNotifyMeText(message: string): Promise<boolean> {
  return deliverNotifyMeText(message, getSetting)
}

/**
 * For alerts that must not be lost (the sermon pipeline's Outcome): post through the n8n
 * "Send Mattermost Alert" workflow (`alertWebhookUrl`), which answers only after Mattermost
 * accepted it. Retried for ~10 minutes; then straight to the Mattermost hook
 * (`mattermostFallbackUrl`, for when n8n is down), then the send-me-a-text webhook. Run it in the
 * background — it can take minutes. Never throws. Delivery lives in server/lib/alert-delivery.ts.
 */
export function sendAlert(alert: Alert): Promise<boolean> {
  return deliverAlert(alert, getSetting)
}

/**
 * For the Settings test button: one attempt at the n8n alert webhook only, so a broken setting
 * shows as an error instead of being hidden by the fallbacks. Resolves to null when it was posted,
 * otherwise to what went wrong.
 */
export function testAlertWebhook(alert: Alert): Promise<string | null> {
  return postAlertOnce(alert, getSetting)
}
