import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  cancelReminderRun,
  createFairBoothSchedule,
  createSignup,
  deleteFairBoothSchedule,
  deleteRosterAttrs,
  deleteSignup,
  getFairBoothSchedule,
  listFairBoothSchedules,
  listReminderRuns,
  listSignups,
  moveSignup,
  moveSignupRow,
  previewReminderRun,
  queueReminderRuns,
  rescheduleReminderRun,
  sendReminderRunNow,
  updateFairBoothSchedule,
  updateSignup,
  upsertRosterAttrs,
} from '../services/fair-booth.js'

// The handlers live in server/services/fair-booth.ts, which the Start server functions
// (src/lib/server-fns/fair-booth.functions.ts) call too.
export const fairBoothRouter = Router()

// ── Envelope CRUD ──────────────────────────────────────────────────────

fairBoothRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(listFairBoothSchedules())
  }),
)

fairBoothRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createFairBoothSchedule(req.body))
  }),
)

fairBoothRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getFairBoothSchedule(Number(req.params.id)))
  }),
)

fairBoothRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateFairBoothSchedule(Number(req.params.id), req.body))
  }),
)

fairBoothRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteFairBoothSchedule(Number(req.params.id)))
  }),
)

// ── Roster attrs (sparse per-schedule per-person) ──────────────────────

fairBoothRouter.put(
  '/:id/roster-attrs/:personId',
  asyncHandler(async (req, res) => {
    const {row, created} = upsertRosterAttrs(Number(req.params.id), Number(req.params.personId), req.body)
    res.status(created ? 201 : 200).json(row)
  }),
)

fairBoothRouter.delete(
  '/:id/roster-attrs/:personId',
  asyncHandler(async (req, res) => {
    res.json(deleteRosterAttrs(Number(req.params.id), Number(req.params.personId)))
  }),
)

// ── Signups ────────────────────────────────────────────────────────────

fairBoothRouter.get(
  '/:id/signups',
  asyncHandler(async (req, res) => {
    res.json(listSignups(Number(req.params.id), req.query.day))
  }),
)

fairBoothRouter.post(
  '/:id/signups',
  asyncHandler(async (req, res) => {
    res.status(201).json(createSignup(Number(req.params.id), req.body))
  }),
)

fairBoothRouter.put(
  '/:id/signups/:signupId',
  asyncHandler(async (req, res) => {
    res.json(updateSignup(Number(req.params.id), Number(req.params.signupId), req.body))
  }),
)

fairBoothRouter.delete(
  '/:id/signups/:signupId',
  asyncHandler(async (req, res) => {
    res.json(deleteSignup(Number(req.params.id), Number(req.params.signupId)))
  }),
)

fairBoothRouter.post(
  '/:id/signups/:signupId/move',
  asyncHandler(async (req, res) => {
    res.json(moveSignup(Number(req.params.signupId), req.body.direction))
  }),
)

fairBoothRouter.post(
  '/:id/signups/:signupId/row',
  asyncHandler(async (req, res) => {
    res.json(moveSignupRow(Number(req.params.signupId), req.body.direction))
  }),
)

// ── Reminder Runs ──────────────────────────────────────────────────────
// Nightly "you're up next" texts — see docs/adr/0018-fair-booth-reminder-runs.md.

fairBoothRouter.get(
  '/:id/reminders',
  asyncHandler(async (req, res) => {
    res.json(listReminderRuns(Number(req.params.id)))
  }),
)

fairBoothRouter.post(
  '/:id/reminders',
  asyncHandler(async (req, res) => {
    res.status(201).json(queueReminderRuns(Number(req.params.id), req.body))
  }),
)

fairBoothRouter.get(
  '/reminders/:runId/preview',
  asyncHandler(async (req, res) => {
    res.json(previewReminderRun(Number(req.params.runId)))
  }),
)

fairBoothRouter.post(
  '/reminders/:runId/cancel',
  asyncHandler(async (req, res) => {
    res.json(cancelReminderRun(Number(req.params.runId)))
  }),
)

fairBoothRouter.post(
  '/reminders/:runId/reschedule',
  asyncHandler(async (req, res) => {
    res.json(rescheduleReminderRun(Number(req.params.runId)))
  }),
)

fairBoothRouter.post(
  '/reminders/:runId/send-now',
  asyncHandler(async (req, res) => {
    res.json(await sendReminderRunNow(Number(req.params.runId)))
  }),
)
