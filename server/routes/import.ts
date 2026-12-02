import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {executeImport, previewImport} from '../services/csv-import.js'

// The handlers live in server/services/csv-import.ts, which the Start server functions
// (src/lib/server-fns/import.functions.ts) call too. Their failures are HttpErrors (400 for the
// preview, 500 for the import), which asyncHandler answers without reporting them to Sentry.
export const importRouter = Router()

// POST /api/import/preview - Parse CSV and return preview
importRouter.post(
  '/preview',
  asyncHandler(async (req, res) => {
    res.json(previewImport(req.body))
  }),
)

// POST /api/import/execute - Execute import
importRouter.post(
  '/execute',
  asyncHandler(async (req, res) => {
    res.json(executeImport(req.body))
  }),
)
