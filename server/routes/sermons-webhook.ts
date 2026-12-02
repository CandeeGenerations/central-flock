import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {sendWebhookResult} from '../webhooks/result.js'
import {createSermonFromWebhook, getSpeakerKeys} from '../webhooks/sermons.js'

// Hand-off from the sermon pipeline via cgen-api. The handlers live in server/webhooks/sermons.ts,
// shared with the Start server routes.
export const sermonsWebhookRouter = Router()

export {recoverUngeneratedSermons} from '../webhooks/sermons.js'

// GET /webhooks/sermons/speaker-keys — lets the pipeline reject an unknown key before transcribing
sermonsWebhookRouter.get(
  '/speaker-keys',
  asyncHandler(async (_req, res) => sendWebhookResult(res, await getSpeakerKeys())),
)

// POST /webhooks/sermons — create the Sermon, answer 202, generate in the background
sermonsWebhookRouter.post(
  '/',
  asyncHandler(async (req, res) => sendWebhookResult(res, await createSermonFromWebhook({body: req.body}))),
)
