import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  applyMusicScan,
  createMusicScan,
  discardMusicScan,
  getMusicScan,
  listMusicScans,
  updateMusicScan,
} from '../services/music-scans.js'

// Schedule Scan: photos of the pastor's pages in, a reviewable proposal out, and
// the week created only on apply. Mounted at /api/schedules/music/scans, ahead
// of the music-schedules router. See CONTEXT.md → Schedule Scan.
// The logic lives in server/services/music-scans.ts, which the server functions in
// src/lib/server-fns/music-scans.functions.ts call too.

export const musicScheduleScansRouter = Router()

musicScheduleScansRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(await createMusicScan(req.body))
  }),
)

musicScheduleScansRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(listMusicScans())
  }),
)

musicScheduleScansRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getMusicScan(Number(req.params.id)))
  }),
)

musicScheduleScansRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateMusicScan(Number(req.params.id), req.body))
  }),
)

musicScheduleScansRouter.post(
  '/:id/apply',
  asyncHandler(async (req, res) => {
    res.json(applyMusicScan(Number(req.params.id)))
  }),
)

musicScheduleScansRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    discardMusicScan(Number(req.params.id))
    res.status(204).end()
  }),
)
