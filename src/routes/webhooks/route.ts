import {createFileRoute} from '@tanstack/react-router'
import {createMiddleware} from '@tanstack/react-start'

import {webhookNotFound} from './-webhook'

// /webhooks/*: cgen-api's calls into Central Flock (RSVP, attendance, nursery, sermons, quotes).
// Byte-identical to the Express routes they replace (plans/tanstack-migration.md, Phase 4 step 3):
// same paths, methods, statuses, JSON bodies, X-Internal-Secret check and 120/minute limit.
//
// This middleware runs for every path under /webhooks, as Express's app.use('/webhooks', ...) did:
// parse the JSON body, count the request, check the secret, then add the rate-limit headers to
// whatever the handler answers. The splat route ($.ts) gives unknown paths Express's 404.
const webhookGuard = createMiddleware().server(async ({request, next}) => {
  const {guardWebhookRequest, withHeaders} = await import('../../../server/start/webhooks')
  const outcome = await guardWebhookRequest(request)
  if ('refusal' in outcome) return outcome.refusal
  const result = await next({context: {webhookBody: outcome.body}})
  withHeaders(result.response, outcome.headers)
  return result
})

export const Route = createFileRoute('/webhooks')({
  server: {
    middleware: [webhookGuard],
    handlers: {ANY: webhookNotFound},
  },
})
