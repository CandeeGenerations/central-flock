import {Router} from 'express'

import {getNurseryDay} from '../webhooks/nursery.js'
import {sendWebhookResult} from '../webhooks/result.js'

// Read-only Nursery schedule for cgen-api's /api/nursery/day (the reminder bot). The handler lives
// in server/webhooks/nursery.ts, shared with the Start server route.
export const nurseryWebhookRouter = Router()

// GET /webhooks/nursery/day?date=YYYY-MM-DD — defaults to the coming Sunday (Eastern).
nurseryWebhookRouter.get('/day', (req, res) => {
  sendWebhookResult(res, getNurseryDay({date: typeof req.query.date === 'string' ? req.query.date : undefined}))
})
