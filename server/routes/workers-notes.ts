import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  createWorkersNotesEdition,
  deleteBettyLukensStory,
  deleteWorkersNotesEdition,
  deleteYearlyTheme,
  getWorkersNotesEdition,
  getYearlyTheme,
  listBettyLukensStories,
  listWorkersNotesEditions,
  listYearlyThemes,
  saveBettyLukensStory,
  saveWorkersNotesBlocks,
  saveWorkersNotesLessons,
  saveWorkersNotesMonths,
  saveYearlyTheme,
  searchWorkersNotesHymns,
  updateWorkersNotesEdition,
} from '../services/workers-notes.js'

export const workersNotesRouter = Router()

// Mounted at /api/schedules/workers-notes, ahead of the generic schedules
// router (same pattern as fair-booth). See CONTEXT.md → Workers' Notes.
// The logic lives in server/services/workers-notes.ts, which the server functions in
// src/lib/server-fns/workers-notes.functions.ts call too.

workersNotesRouter.get(
  '/themes',
  asyncHandler(async (_req, res) => {
    res.json(listYearlyThemes())
  }),
)

workersNotesRouter.get(
  '/themes/:year',
  asyncHandler(async (req, res) => {
    res.json(getYearlyTheme(Number(req.params.year)))
  }),
)

workersNotesRouter.put(
  '/themes/:year',
  asyncHandler(async (req, res) => {
    res.json(saveYearlyTheme(Number(req.params.year), req.body))
  }),
)

workersNotesRouter.delete(
  '/themes/:year',
  asyncHandler(async (req, res) => {
    deleteYearlyTheme(Number(req.params.year))
    res.status(204).end()
  }),
)

workersNotesRouter.get(
  '/stories',
  asyncHandler(async (_req, res) => {
    res.json(listBettyLukensStories())
  }),
)

workersNotesRouter.put(
  '/stories/:number',
  asyncHandler(async (req, res) => {
    res.json(saveBettyLukensStory(Number(req.params.number), req.body))
  }),
)

workersNotesRouter.delete(
  '/stories/:number',
  asyncHandler(async (req, res) => {
    deleteBettyLukensStory(Number(req.params.number))
    res.status(204).end()
  }),
)

workersNotesRouter.get(
  '/hymns',
  asyncHandler(async (req, res) => {
    res.json(searchWorkersNotesHymns(req.query))
  }),
)

workersNotesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(listWorkersNotesEditions())
  }),
)

workersNotesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createWorkersNotesEdition(req.body))
  }),
)

workersNotesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getWorkersNotesEdition(Number(req.params.id)))
  }),
)

workersNotesRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateWorkersNotesEdition(Number(req.params.id), req.body))
  }),
)

workersNotesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    deleteWorkersNotesEdition(Number(req.params.id))
    res.status(204).end()
  }),
)

workersNotesRouter.put(
  '/:id/blocks',
  asyncHandler(async (req, res) => {
    res.json(saveWorkersNotesBlocks(Number(req.params.id), req.body))
  }),
)

workersNotesRouter.put(
  '/:id/months',
  asyncHandler(async (req, res) => {
    res.json(saveWorkersNotesMonths(Number(req.params.id), req.body))
  }),
)

workersNotesRouter.put(
  '/:id/lessons',
  asyncHandler(async (req, res) => {
    res.json(saveWorkersNotesLessons(Number(req.params.id), req.body))
  }),
)
