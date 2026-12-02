import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  type SendMessageInput,
  cancelMessage,
  deleteMessages,
  duplicateMessage,
  getMessage,
  getMessageStatus,
  listMessages,
  resendFailedRecipients,
  resumeMessage,
  sendMessage,
  sendMessageNow,
  updateMessage,
} from '../services/messages.js'

// The logic lives in server/services/messages.ts, which the Messages server functions call too.
export {processSendJob} from '../services/messages.js'

export const messagesRouter = Router()

const queryString = (value: unknown) => (typeof value === 'string' ? value : undefined)

// POST /api/messages/send - Send message
messagesRouter.post(
  '/send',
  asyncHandler(async (req, res) => {
    res.status(201).json(sendMessage(req.body as SendMessageInput))
  }),
)

// POST /api/messages/delete - Delete messages by IDs
messagesRouter.post(
  '/delete',
  asyncHandler(async (req, res) => {
    res.json(deleteMessages((req.body as {ids?: number[]}).ids))
  }),
)

// GET /api/messages - Message history
messagesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(listMessages(queryString(req.query.search)))
  }),
)

// GET /api/messages/:id - Message detail
messagesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getMessage(Number(req.params.id)))
  }),
)

// GET /api/messages/:id/status - Poll send progress
messagesRouter.get(
  '/:id/status',
  asyncHandler(async (req, res) => {
    res.json(getMessageStatus(Number(req.params.id)))
  }),
)

// PUT /api/messages/:id - Edit a scheduled/past_due message
messagesRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateMessage(Number(req.params.id), req.body as SendMessageInput))
  }),
)

// POST /api/messages/:id/cancel - Cancel in-progress batch
messagesRouter.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    res.json(cancelMessage(Number(req.params.id)))
  }),
)

// POST /api/messages/:id/send-now - Immediately send a scheduled or past_due message
messagesRouter.post(
  '/:id/send-now',
  asyncHandler(async (req, res) => {
    res.json(sendMessageNow(Number(req.params.id)))
  }),
)

// POST /api/messages/:id/resume - Resume a stuck sending job
messagesRouter.post(
  '/:id/resume',
  asyncHandler(async (req, res) => {
    res.json(resumeMessage(Number(req.params.id)))
  }),
)

// POST /api/messages/:id/resend-failed - Put failed recipients back in the queue and send to them again
messagesRouter.post(
  '/:id/resend-failed',
  asyncHandler(async (req, res) => {
    res.json(resendFailedRecipients(Number(req.params.id)))
  }),
)

// POST /api/messages/:id/duplicate - Duplicate a message as a new draft
messagesRouter.post(
  '/:id/duplicate',
  asyncHandler(async (req, res) => {
    res.json(duplicateMessage(Number(req.params.id)))
  }),
)
