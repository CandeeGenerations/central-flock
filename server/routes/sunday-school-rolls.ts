import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  createSundaySchoolRoll,
  deleteSundaySchoolRoll,
  getSundaySchoolRoll,
  listSundaySchoolRolls,
  saveRollSheets,
  updateSundaySchoolRoll,
} from '../services/sunday-school-rolls.js'

export const sundaySchoolRollsRouter = Router()

// Mounted at /api/schedules/sunday-school-rolls, ahead of the generic schedules
// router (same pattern as fair-booth and workers-notes).
// See CONTEXT.md → Sunday School Roll. The handlers live in server/services/sunday-school-rolls.ts,
// which the Start server functions (src/lib/server-fns/sunday-school-rolls.functions.ts) call too.

sundaySchoolRollsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(listSundaySchoolRolls())
  }),
)

sundaySchoolRollsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createSundaySchoolRoll(req.body))
  }),
)

sundaySchoolRollsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getSundaySchoolRoll(Number(req.params.id)))
  }),
)

sundaySchoolRollsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateSundaySchoolRoll(Number(req.params.id), req.body))
  }),
)

sundaySchoolRollsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    deleteSundaySchoolRoll(Number(req.params.id))
    res.status(204).end()
  }),
)

sundaySchoolRollsRouter.put(
  '/:id/sheets',
  asyncHandler(async (req, res) => {
    res.json(saveRollSheets(Number(req.params.id), req.body))
  }),
)
