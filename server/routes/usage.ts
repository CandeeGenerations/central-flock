import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {recentEntities, recordVisit, sectionScores} from '../services/usage.js'

// The logic lives in server/services/usage.ts, which the Usage server functions call too.
export const usageRouter = Router()

// POST /api/usage/visit - log one navigation
usageRouter.post(
  '/visit',
  asyncHandler(async (req, res) => {
    res.json(recordVisit(req.body?.path))
  }),
)

// GET /api/usage/sections - frecency score per section (drives nav reorder)
usageRouter.get(
  '/sections',
  asyncHandler(async (_req, res) => {
    res.json(sectionScores())
  }),
)

// GET /api/usage/recents - frecent entity deep-links with live labels
usageRouter.get(
  '/recents',
  asyncHandler(async (_req, res) => {
    res.json(recentEntities())
  }),
)
