import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  deleteNurserySchedule,
  generateNurserySchedule,
  getNurserySchedule,
  listNurserySchedules,
  updateNurseryAssignment,
  updateNurseryScheduleStatus,
} from '../services/nursery-schedules.js'

// The handlers live in server/services/nursery-schedules.ts, which the Start server functions
// (src/lib/server-fns/nursery.functions.ts) call too.
export const nurserySchedulesRouter = Router()

// ── Schedule CRUD ────────────────────────────────────────────────────

nurserySchedulesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(listNurserySchedules())
  }),
)

nurserySchedulesRouter.post(
  '/generate',
  asyncHandler(async (req, res) => {
    res.json(generateNurserySchedule(req.body))
  }),
)

nurserySchedulesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getNurserySchedule(Number(req.params.id)))
  }),
)

nurserySchedulesRouter.put(
  '/:id/status',
  asyncHandler(async (req, res) => {
    res.json(updateNurseryScheduleStatus(Number(req.params.id), req.body))
  }),
)

nurserySchedulesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteNurserySchedule(Number(req.params.id)))
  }),
)

// ── Assignment Update (manual edit) ──────────────────────────────────

nurserySchedulesRouter.patch(
  '/assignments/:id',
  asyncHandler(async (req, res) => {
    res.json(updateNurseryAssignment(Number(req.params.id), req.body))
  }),
)
