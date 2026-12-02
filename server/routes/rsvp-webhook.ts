import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {sendWebhookResult} from '../webhooks/result.js'
import {getRsvp, respondToRsvp} from '../webhooks/rsvp.js'

// The handlers live in server/webhooks/rsvp.ts, shared with the Start server routes.
export const rsvpWebhookRouter = Router()

// GET /webhooks/rsvp/:token
rsvpWebhookRouter.get(
  '/:token',
  asyncHandler(async (req, res) => sendWebhookResult(res, await getRsvp({token: String(req.params.token)}))),
)

// POST /webhooks/rsvp/:token
rsvpWebhookRouter.post(
  '/:token',
  asyncHandler(async (req, res) =>
    sendWebhookResult(res, await respondToRsvp({token: String(req.params.token), body: req.body})),
  ),
)
