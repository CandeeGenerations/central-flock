import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {sendTestSermonAlert} from '../services/sermon-alerts.js'
import {
  type CreateSermonBody,
  createSermon,
  deleteSermon,
  getSermon,
  getSermonQuoteContext,
  listSermonSeries,
  listSermons,
  promoteSermonQuote,
  regenerateSermon,
  replaceSermonTranscript,
  updateSermon,
  updateSermonQuote,
  updateSermonReflection,
} from '../services/sermons.js'

// The handlers live in server/services/sermons.ts, which the Start server functions
// (src/lib/server-fns/sermons.functions.ts) and the sermons webhook call too.
export const sermonsRouter = Router()

const param = (value: string | string[] | undefined) => parseInt(String(value))

// GET / — sermon list with generated counts
sermonsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(listSermons(req.query))
  }),
)

// GET /series — distinct series names for the filter dropdown
sermonsRouter.get(
  '/series',
  asyncHandler(async (_req, res) => {
    res.json(listSermonSeries())
  }),
)

// POST /test-alert — the Settings test of the alert webhook. Declared before the /:id routes.
sermonsRouter.post(
  '/test-alert',
  asyncHandler(async (_req, res) => {
    res.json(await sendTestSermonAlert())
  }),
)

// POST / — create a sermon and generate its social content
sermonsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(await createSermon(req.body as CreateSermonBody))
  }),
)

// GET /:id — sermon plus everything generated from it
sermonsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getSermon(param(req.params.id)))
  }),
)

// PATCH /:id — metadata only. Transcript changes go through POST /:id/transcript.
sermonsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateSermon(param(req.params.id), req.body as Record<string, unknown>))
  }),
)

// POST /:id/transcript — replace the transcript. Destructive: offsets no longer point anywhere, so
// every generated artifact is discarded and regenerated.
sermonsRouter.post(
  '/:id/transcript',
  asyncHandler(async (req, res) => {
    res.json(await replaceSermonTranscript(param(req.params.id), req.body))
  }),
)

// POST /:id/regenerate — destructive re-run against the stored transcript
sermonsRouter.post(
  '/:id/regenerate',
  asyncHandler(async (req, res) => {
    res.json(await regenerateSermon(param(req.params.id)))
  }),
)

sermonsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteSermon(param(req.params.id)))
  }),
)

// GET /:id/quotes/:quoteId/context — Quote Context, derived from offsets, never stored
sermonsRouter.get(
  '/:id/quotes/:quoteId/context',
  asyncHandler(async (req, res) => {
    res.json(getSermonQuoteContext(param(req.params.id), param(req.params.quoteId)))
  }),
)

// PATCH /:id/quotes/:quoteId — edited_text and used. verbatim_text is never writable.
sermonsRouter.patch(
  '/:id/quotes/:quoteId',
  asyncHandler(async (req, res) => {
    res.json(updateSermonQuote(param(req.params.id), param(req.params.quoteId), req.body))
  }),
)

// POST /:id/quotes/:quoteId/promote — copy a Social Quote into the sermon-prep Quote corpus.
sermonsRouter.post(
  '/:id/quotes/:quoteId/promote',
  asyncHandler(async (req, res) => {
    res.status(201).json(promoteSermonQuote(param(req.params.id), param(req.params.quoteId)))
  }),
)

// PATCH /:id/reflections/:reflectionId — edited_body and used
sermonsRouter.patch(
  '/:id/reflections/:reflectionId',
  asyncHandler(async (req, res) => {
    res.json(updateSermonReflection(param(req.params.id), param(req.params.reflectionId), req.body))
  }),
)
