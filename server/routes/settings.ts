import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {listSettings, testWebhook, updateSetting} from '../services/settings.js'

// The logic lives in server/services/settings.ts, which the Settings server functions call too.
export {getSetting, setSetting} from '../services/settings.js'

export const settingsRouter = Router()

// GET /api/settings - Get all settings
settingsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(listSettings())
  }),
)

// POST /api/settings/test-webhook - Test the configured webhook URL
settingsRouter.post(
  '/test-webhook',
  asyncHandler(async (_req, res) => {
    res.json(await testWebhook())
  }),
)

// PUT /api/settings/:key - Upsert a setting
settingsRouter.put(
  '/:key',
  asyncHandler(async (req, res) => {
    res.json(updateSetting(String(req.params.key), (req.body as {value?: unknown}).value))
  }),
)
