// The /webhooks/* handlers are transport-free (plans/tanstack-migration.md, Phase 4 step 3): each
// takes the parsed params, query and body and returns a status and a JSON body, which the Start server
// routes (src/routes/webhooks/) send.

export interface WebhookResult {
  status: number
  body: unknown
  /** Work to start once the response is on its way (the sermon generation after a 202). */
  afterResponse?: () => void
}

export function webhookResult(status: number, body: unknown, afterResponse?: () => void): WebhookResult {
  return afterResponse ? {status, body, afterResponse} : {status, body}
}
