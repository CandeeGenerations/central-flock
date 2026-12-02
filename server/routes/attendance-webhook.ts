import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {getRecorderSession, getServiceRecord, getWeek, saveServiceRecord} from '../webhooks/attendance.js'
import {sendWebhookResult} from '../webhooks/result.js'

// Public attendance entry, proxied through cgen-api. Per-recorder token is the gate (ADR-0015).
// The handlers live in server/webhooks/attendance.ts, shared with the Start server routes.
export const attendanceWebhookRouter = Router()

// GET /webhooks/attendance/:token — session bootstrap: recorder name + service times.
attendanceWebhookRouter.get(
  '/:token',
  asyncHandler(async (req, res) => sendWebhookResult(res, await getRecorderSession({token: String(req.params.token)}))),
)

// GET /webhooks/attendance/:token/record/:serviceTimeId/:date — existing values.
attendanceWebhookRouter.get(
  '/:token/record/:serviceTimeId/:date',
  asyncHandler(async (req, res) =>
    sendWebhookResult(
      res,
      await getServiceRecord({
        token: String(req.params.token),
        serviceTimeId: String(req.params.serviceTimeId),
        date: String(req.params.date),
      }),
    ),
  ),
)

// GET /webhooks/attendance/:token/week/:weekStart — every record for one week, in one response.
attendanceWebhookRouter.get(
  '/:token/week/:weekStart',
  asyncHandler(async (req, res) =>
    sendWebhookResult(res, await getWeek({token: String(req.params.token), weekStart: String(req.params.weekStart)})),
  ),
)

// POST /webhooks/attendance/:token/record — upsert + append change-log edit.
attendanceWebhookRouter.post(
  '/:token/record',
  asyncHandler(async (req, res) =>
    sendWebhookResult(res, await saveServiceRecord({token: String(req.params.token), body: req.body})),
  ),
)
