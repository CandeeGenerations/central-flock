import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  type TemplateInput,
  createTemplate,
  deleteTemplates,
  duplicateTemplate,
  getTemplate,
  listTemplates,
  updateTemplate,
} from '../services/templates.js'

// The logic lives in server/services/templates.ts, which the Templates server functions call too.
export const templatesRouter = Router()

// GET /api/templates - List all templates
templatesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const {search} = req.query
    res.json(listTemplates(typeof search === 'string' ? search : undefined))
  }),
)

// GET /api/templates/:id - Get single template
templatesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getTemplate(Number(req.params.id)))
  }),
)

// POST /api/templates - Create template
templatesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createTemplate(req.body as TemplateInput))
  }),
)

// PUT /api/templates/:id - Update template
templatesRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateTemplate(Number(req.params.id), req.body as TemplateInput))
  }),
)

// POST /api/templates/:id/duplicate - Duplicate a template
templatesRouter.post(
  '/:id/duplicate',
  asyncHandler(async (req, res) => {
    res.status(201).json(duplicateTemplate(Number(req.params.id)))
  }),
)

// POST /api/templates/delete - Bulk delete templates
templatesRouter.post(
  '/delete',
  asyncHandler(async (req, res) => {
    res.json(deleteTemplates((req.body as {ids?: number[]}).ids))
  }),
)
