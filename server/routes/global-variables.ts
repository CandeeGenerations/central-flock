import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  createGlobalVariable,
  deleteGlobalVariables,
  getGlobalVariable,
  listGlobalVariables,
  updateGlobalVariable,
} from '../services/global-variables.js'

// The logic lives in server/services/global-variables.ts, which the server functions call too.
export const globalVariablesRouter = Router()

// GET /api/global-variables - List all
globalVariablesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const {search} = req.query
    res.json(listGlobalVariables(typeof search === 'string' ? search : undefined))
  }),
)

// GET /api/global-variables/:id - Get by ID
globalVariablesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getGlobalVariable(Number(req.params.id)))
  }),
)

// POST /api/global-variables - Create
globalVariablesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createGlobalVariable(req.body as {name?: string; value?: string}))
  }),
)

// PUT /api/global-variables/:id - Update
globalVariablesRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateGlobalVariable(Number(req.params.id), req.body as {name?: string; value?: string}))
  }),
)

// POST /api/global-variables/delete - Bulk delete
globalVariablesRouter.post(
  '/delete',
  asyncHandler(async (req, res) => {
    res.json(deleteGlobalVariables((req.body as {ids?: number[]}).ids))
  }),
)
