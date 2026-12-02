import type {NextFunction, Request, Response} from 'express'
import rateLimit from 'express-rate-limit'

import {WEBHOOKS_RATE_LIMIT, checkInternalSecret} from '../webhooks/guard.js'
import {sendWebhookResult} from '../webhooks/result.js'

export {secretMatches} from '../webhooks/guard.js'

/**
 * Shared middleware for cgen-api → Central Flock internal webhooks.
 * Validates the X-Internal-Secret header against CENTRAL_FLOCK_INTERNAL_SECRET env var.
 * The rule itself is in server/webhooks/guard.ts, shared with the Start server routes.
 */
export function requireInternalSecret(req: Request, res: Response, next: NextFunction): void {
  const refusal = checkInternalSecret(req.header('X-Internal-Secret'))
  if (refusal) {
    sendWebhookResult(res, refusal)
    return
  }
  next()
}

// One bucket for every request (see WEBHOOKS_RATE_LIMIT); Start's server routes count the same way.
export const webhooksRateLimit = rateLimit({
  windowMs: WEBHOOKS_RATE_LIMIT.windowMs,
  limit: WEBHOOKS_RATE_LIMIT.limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: () => WEBHOOKS_RATE_LIMIT.key,
  validate: {xForwardedForHeader: false},
  message: WEBHOOKS_RATE_LIMIT.message,
})
