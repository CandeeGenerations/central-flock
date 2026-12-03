import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  checkSpecialRepeatWarnings,
  createSpecial,
  deleteSpecial,
  extractSpecialFromYoutube,
  getSpecial,
  listSpecials,
  listSpecialsByHymn,
  listSpecialsByPerson,
  markSpecialReviewed,
  removeSpecialSheetMusic,
  updateSpecial,
  uploadSpecialSheetMusic,
} from '../services/specials.js'

// The handlers live in server/services/specials.ts, which the Start server functions
// (src/lib/server-fns/specials.functions.ts) call too.
export const specialsRouter = Router()

// GET /api/specials
specialsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(listSpecials(req.query))
  }),
)

// GET /api/specials/:id
specialsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getSpecial(Number(req.params.id)))
  }),
)

// POST /api/specials
specialsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createSpecial(req.body))
  }),
)

// PATCH /api/specials/:id
specialsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateSpecial(Number(req.params.id), req.body))
  }),
)

// POST /api/specials/:id/mark-reviewed
specialsRouter.post(
  '/:id/mark-reviewed',
  asyncHandler(async (req, res) => {
    res.json(markSpecialReviewed(Number(req.params.id)))
  }),
)

// DELETE /api/specials/:id
specialsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteSpecial(Number(req.params.id)))
  }),
)

// POST /api/specials/:id/sheet-music
specialsRouter.post(
  '/:id/sheet-music',
  asyncHandler(async (req, res) => {
    res.json(uploadSpecialSheetMusic(Number(req.params.id), req.body))
  }),
)

// DELETE /api/specials/:id/sheet-music
specialsRouter.delete(
  '/:id/sheet-music',
  asyncHandler(async (req, res) => {
    res.json(removeSpecialSheetMusic(Number(req.params.id)))
  }),
)

// POST /api/specials/from-youtube — pure extraction; does not write to DB
specialsRouter.post(
  '/from-youtube',
  asyncHandler(async (req, res) => {
    res.json(await extractSpecialFromYoutube(req.body))
  }),
)

// GET /api/specials/repeat-warnings
specialsRouter.get(
  '/repeat-warnings/check',
  asyncHandler(async (req, res) => {
    res.json(checkSpecialRepeatWarnings(req.query))
  }),
)

// GET /api/specials/by-person/:personId — used for the Person detail cross-link
specialsRouter.get(
  '/by-person/:personId',
  asyncHandler(async (req, res) => {
    res.json(listSpecialsByPerson(Number(req.params.personId)))
  }),
)

// GET /api/specials/by-hymn/:hymnId — used for the Hymn detail cross-link
specialsRouter.get(
  '/by-hymn/:hymnId',
  asyncHandler(async (req, res) => {
    res.json(listSpecialsByHymn(Number(req.params.hymnId)))
  }),
)
