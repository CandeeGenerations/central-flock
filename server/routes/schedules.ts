import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {sendScheduleImage} from '../services/schedule-send-image.js'
import {
  clearSpecialMusicCells,
  createHousehold,
  createSchedule,
  deleteHousehold,
  deleteSchedule,
  duplicateSchedule,
  getSchedule,
  getSpecialMusicCells,
  listHouseholds,
  listSchedules,
  readSettings,
  updateHousehold,
  updateSchedule,
  updateSchedulesSettings,
  uploadSchedulesLogo,
} from '../services/schedules.js'

// The handlers live in server/services/schedules.ts (and schedule-send-image.ts), which the Start server
// functions (src/lib/server-fns/schedules.functions.ts) call too.
export const schedulesRouter = Router()

// ── Settings ────────────────────────────────────────────────────────────

schedulesRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    res.json(readSettings())
  }),
)

schedulesRouter.put(
  '/settings',
  asyncHandler(async (req, res) => {
    res.json(updateSchedulesSettings(req.body))
  }),
)

schedulesRouter.post(
  '/settings/logo',
  asyncHandler(async (req, res) => {
    res.json(uploadSchedulesLogo(req.body))
  }),
)

// ── Households ─────────────────────────────────────────────────────────

schedulesRouter.get(
  '/households',
  asyncHandler(async (_req, res) => {
    res.json(listHouseholds())
  }),
)

schedulesRouter.post(
  '/households',
  asyncHandler(async (req, res) => {
    res.status(201).json(createHousehold(req.body))
  }),
)

schedulesRouter.put(
  '/households/:hid',
  asyncHandler(async (req, res) => {
    res.json(updateHousehold(Number(req.params.hid), req.body))
  }),
)

schedulesRouter.delete(
  '/households/:hid',
  asyncHandler(async (req, res) => {
    res.json(deleteHousehold(Number(req.params.hid)))
  }),
)

// ── Envelope CRUD (any type) ───────────────────────────────────────────

schedulesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(listSchedules(req.query.type))
  }),
)

schedulesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createSchedule(req.body))
  }),
)

schedulesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getSchedule(Number(req.params.id)))
  }),
)

schedulesRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateSchedule(Number(req.params.id), req.body))
  }),
)

schedulesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteSchedule(Number(req.params.id)))
  }),
)

// POST /api/schedules/:id/duplicate — clone a special_music schedule at a new scope.
schedulesRouter.post(
  '/:id/duplicate',
  asyncHandler(async (req, res) => {
    res.status(201).json(duplicateSchedule(Number(req.params.id), req.body))
  }),
)

// DELETE /api/schedules/:id/cells — empty a special_music schedule (its entries, not the envelope).
schedulesRouter.delete(
  '/:id/cells',
  asyncHandler(async (req, res) => {
    res.json(clearSpecialMusicCells(Number(req.params.id)))
  }),
)

// GET /api/schedules/:id/cells — the special_music rows in scope, with performers.
schedulesRouter.get(
  '/:id/cells',
  asyncHandler(async (req, res) => {
    res.json(getSpecialMusicCells(Number(req.params.id)))
  }),
)

// ── Generic Send-Image ──────────────────────────────────────────────────
// A base64 JPEG + recipient person ids, sent via Messages. Generic across schedule types — replaces
// /api/nursery/send-image for new callers.
schedulesRouter.post(
  '/send-image',
  asyncHandler(async (req, res) => {
    res.json(await sendScheduleImage(req.body, 'schedules'))
  }),
)
