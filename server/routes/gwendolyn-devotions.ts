import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  checkGwendolynBlocks,
  createGwendolynDevotional,
  deleteGwendolynDevotional,
  getGwendolynDevotional,
  listGwendolynDevotionals,
  parseGwendolynText,
  regenerateGwendolynHashtags,
  scheduleGwendolynMessage,
  updateGwendolynDevotional,
  updateGwendolynStatus,
} from '../services/gwendolyn-devotions.js'

// /api/gwendolyn-devotions for the legacy entry. The logic lives in services/gwendolyn-devotions.ts,
// which the server functions in src/lib/server-fns/gwendolyn-devotions.functions.ts call too; a
// service's HttpError answers with its status and `{error}` through asyncHandler.

export const gwendolynDevotionsRouter = Router()

const idOf = (raw: unknown) => parseInt(String(raw))

gwendolynDevotionsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await listGwendolynDevotionals(req.query))
  }),
)

gwendolynDevotionsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getGwendolynDevotional(idOf(req.params.id)))
  }),
)

gwendolynDevotionsRouter.post(
  '/parse',
  asyncHandler(async (req, res) => {
    res.json(await parseGwendolynText((req.body as {rawText?: unknown}).rawText))
  }),
)

gwendolynDevotionsRouter.post(
  '/check',
  asyncHandler(async (req, res) => {
    res.json(await checkGwendolynBlocks(req.body))
  }),
)

gwendolynDevotionsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createGwendolynDevotional(req.body))
  }),
)

gwendolynDevotionsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateGwendolynDevotional(idOf(req.params.id), req.body))
  }),
)

gwendolynDevotionsRouter.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    res.json(updateGwendolynStatus(idOf(req.params.id), (req.body as {status?: unknown}).status))
  }),
)

gwendolynDevotionsRouter.post(
  '/:id/regenerate-hashtags',
  asyncHandler(async (req, res) => {
    res.json(await regenerateGwendolynHashtags(idOf(req.params.id)))
  }),
)

gwendolynDevotionsRouter.post(
  '/:id/schedule-message',
  asyncHandler(async (req, res) => {
    res.status(201).json(scheduleGwendolynMessage(idOf(req.params.id), req.body))
  }),
)

gwendolynDevotionsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteGwendolynDevotional(idOf(req.params.id)))
  }),
)
