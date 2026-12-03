import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  createNurseryWorker,
  deleteNurseryWorker,
  listNurseryServiceConfig,
  listNurseryWorkers,
  updateNurseryServiceConfig,
  updateNurseryWorker,
  updateNurseryWorkerServices,
} from '../services/nursery.js'
import {sendScheduleImage} from '../services/schedule-send-image.js'

// The handlers live in server/services/nursery.ts (and schedule-send-image.ts), which the Start server
// functions (src/lib/server-fns/nursery.functions.ts) call too.
export const nurseryRouter = Router()

// ── Workers ──────────────────────────────────────────────────────────

nurseryRouter.get(
  '/workers',
  asyncHandler(async (_req, res) => {
    res.json(listNurseryWorkers())
  }),
)

nurseryRouter.post(
  '/workers',
  asyncHandler(async (req, res) => {
    res.json(createNurseryWorker(req.body))
  }),
)

nurseryRouter.put(
  '/workers/:id',
  asyncHandler(async (req, res) => {
    res.json(updateNurseryWorker(Number(req.params.id), req.body))
  }),
)

nurseryRouter.delete(
  '/workers/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteNurseryWorker(Number(req.params.id)))
  }),
)

nurseryRouter.put(
  '/workers/:id/services',
  asyncHandler(async (req, res) => {
    res.json(updateNurseryWorkerServices(Number(req.params.id), req.body))
  }),
)

// ── Service Config ───────────────────────────────────────────────────

nurseryRouter.get(
  '/service-config',
  asyncHandler(async (_req, res) => {
    res.json(listNurseryServiceConfig())
  }),
)

nurseryRouter.put(
  '/service-config/:serviceTimeId',
  asyncHandler(async (req, res) => {
    res.json(updateNurseryServiceConfig(Number(req.params.serviceTimeId), req.body))
  }),
)

// Settings (logo + footer text + title prefix) moved to /api/schedules.
// See server/services/schedules.ts and ADR 0006.

// ── Send Schedule as Image ──────────────────────────────────────────
// A base64 JPEG and recipient person ids, sent via Messages (AppleScript clipboard-paste UI automation).
nurseryRouter.post(
  '/send-image',
  asyncHandler(async (req, res) => {
    res.json(await sendScheduleImage(req.body, 'nursery'))
  }),
)
