import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {ingestQuote} from '../webhooks/quotes.js'
import {sendWebhookResult} from '../webhooks/result.js'

// The handler lives in server/webhooks/quotes.ts, shared with the Start server route.
export const quotesWebhookRouter = Router()

// POST /webhooks/quotes — ingest a quote from cgen-api (upsert by externalId)
quotesWebhookRouter.post(
  '/',
  asyncHandler(async (req, res) => sendWebhookResult(res, await ingestQuote({body: req.body}))),
)
