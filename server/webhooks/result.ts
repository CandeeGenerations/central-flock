import type {Response} from 'express'

// The /webhooks/* handlers are transport-free (plans/tanstack-migration.md, Phase 4 step 3): each
// takes the parsed params, query and body and returns a status and a JSON body. The Express
// routers (server/routes/*-webhook.ts, still what the legacy entry serves) and the Start server
// routes (src/routes/webhooks/) both call them, so the two answer the same while both exist.

export interface WebhookResult {
  status: number
  body: unknown
  /** Work to start once the response is on its way (the sermon generation after a 202). */
  afterResponse?: () => void
}

export function webhookResult(status: number, body: unknown, afterResponse?: () => void): WebhookResult {
  return afterResponse ? {status, body, afterResponse} : {status, body}
}

/** Express side: answer with the result exactly as the routers did before the split. */
export function sendWebhookResult(res: Response, result: WebhookResult): void {
  res.status(result.status).json(result.body)
  result.afterResponse?.()
}
