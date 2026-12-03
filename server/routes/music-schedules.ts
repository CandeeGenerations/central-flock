import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  addMusicService,
  copyMusicWeek,
  copyServiceOrder,
  createMusicWeek,
  deleteMusicService,
  deleteMusicWeek,
  getMusicWeek,
  listCopySources,
  listMusicWeekYears,
  listMusicWeeks,
  nextEpisode,
  rewriteBoothLine,
  saveBoothLines,
  saveMusicLines,
  saveServiceAsDefault,
  searchMusicHymns,
  updateMusicService,
  updateMusicWeek,
} from '../services/music-schedules.js'

export const musicSchedulesRouter = Router()

// Mounted at /api/schedules/music, ahead of the generic schedules router (same
// pattern as fair-booth and workers-notes). See CONTEXT.md → Music Schedule.
// The logic lives in server/services/music-schedules.ts, which the server functions in
// src/lib/server-fns/music-schedules.functions.ts call too; a service's HttpError answers with its
// status and `{error}` through asyncHandler.

musicSchedulesRouter.get(
  '/hymns',
  asyncHandler(async (req, res) => {
    res.json(searchMusicHymns(req.query))
  }),
)

musicSchedulesRouter.get(
  '/episodes/next',
  asyncHandler(async (req, res) => {
    res.json(nextEpisode(req.query))
  }),
)

musicSchedulesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(listMusicWeeks(req.query))
  }),
)

musicSchedulesRouter.get(
  '/years',
  asyncHandler(async (_req, res) => {
    res.json(listMusicWeekYears())
  }),
)

musicSchedulesRouter.get(
  '/copy-sources',
  asyncHandler(async (req, res) => {
    res.json(listCopySources(req.query))
  }),
)

musicSchedulesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createMusicWeek(req.body))
  }),
)

musicSchedulesRouter.post(
  '/:id/copy',
  asyncHandler(async (req, res) => {
    res.status(201).json(copyMusicWeek(Number(req.params.id), req.body))
  }),
)

musicSchedulesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getMusicWeek(Number(req.params.id)))
  }),
)

musicSchedulesRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateMusicWeek(Number(req.params.id), req.body))
  }),
)

musicSchedulesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    deleteMusicWeek(Number(req.params.id))
    res.status(204).end()
  }),
)

musicSchedulesRouter.post(
  '/:id/services',
  asyncHandler(async (req, res) => {
    res.status(201).json(addMusicService(Number(req.params.id), req.body))
  }),
)

musicSchedulesRouter.patch(
  '/:id/services/:serviceId',
  asyncHandler(async (req, res) => {
    res.json(updateMusicService(Number(req.params.id), Number(req.params.serviceId), req.body))
  }),
)

musicSchedulesRouter.delete(
  '/:id/services/:serviceId',
  asyncHandler(async (req, res) => {
    deleteMusicService(Number(req.params.id), Number(req.params.serviceId))
    res.status(204).end()
  }),
)

musicSchedulesRouter.put(
  '/:id/services/:serviceId/lines',
  asyncHandler(async (req, res) => {
    res.json(saveMusicLines(Number(req.params.id), Number(req.params.serviceId), req.body))
  }),
)

musicSchedulesRouter.post(
  '/:id/services/:serviceId/copy-order',
  asyncHandler(async (req, res) => {
    res.json(copyServiceOrder(Number(req.params.id), Number(req.params.serviceId), req.body))
  }),
)

musicSchedulesRouter.put(
  '/:id/services/:serviceId/booth-lines',
  asyncHandler(async (req, res) => {
    res.json(saveBoothLines(Number(req.params.id), Number(req.params.serviceId), req.body))
  }),
)

musicSchedulesRouter.post(
  '/:id/services/:serviceId/booth-lines/:slot/rewrite',
  asyncHandler(async (req, res) => {
    res.json(rewriteBoothLine(Number(req.params.id), Number(req.params.serviceId), String(req.params.slot)))
  }),
)

musicSchedulesRouter.post(
  '/:id/services/:serviceId/save-as-default',
  asyncHandler(async (req, res) => {
    res.json(saveServiceAsDefault(Number(req.params.id), Number(req.params.serviceId)))
  }),
)
