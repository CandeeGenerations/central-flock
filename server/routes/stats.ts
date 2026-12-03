import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {getStats, getStatsOverTime} from '../services/stats.js'

// The logic lives in server/services/stats.ts, which the Stats server functions call too.
export const statsRouter = Router()

statsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(getStats())
  }),
)

statsRouter.get(
  '/over-time',
  asyncHandler(async (req, res) => {
    const from = req.query.from as string | undefined
    const to = req.query.to as string | undefined
    res.json(getStatsOverTime(from, to))
  }),
)
