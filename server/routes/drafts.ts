import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  type DraftInput,
  createDraft,
  deleteDrafts,
  duplicateDraft,
  getDraft,
  listDrafts,
  updateDraft,
} from '../services/drafts.js'

// The logic lives in server/services/drafts.ts, which the Drafts server functions call too.
export const draftsRouter = Router()

// GET /api/drafts - List all drafts
draftsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const {search} = req.query
    res.json(listDrafts(typeof search === 'string' ? search : undefined))
  }),
)

// GET /api/drafts/:id - Get single draft
draftsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getDraft(Number(req.params.id)))
  }),
)

// POST /api/drafts - Create draft
draftsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createDraft(req.body as DraftInput))
  }),
)

// PUT /api/drafts/:id - Update draft
draftsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateDraft(Number(req.params.id), req.body as DraftInput))
  }),
)

// POST /api/drafts/:id/duplicate - Duplicate a draft
draftsRouter.post(
  '/:id/duplicate',
  asyncHandler(async (req, res) => {
    res.status(201).json(duplicateDraft(Number(req.params.id)))
  }),
)

// POST /api/drafts/delete - Bulk delete drafts
draftsRouter.post(
  '/delete',
  asyncHandler(async (req, res) => {
    res.json(deleteDrafts((req.body as {ids?: number[]}).ids))
  }),
)
