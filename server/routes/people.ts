import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  type PeopleListQuery,
  createPerson,
  deletePerson,
  exportPeopleCsv,
  findDuplicatePeople,
  getPerson,
  listPeople,
  togglePersonStatus,
  updatePerson,
} from '../services/people.js'

// The handlers live in server/services/people.ts, which the Start server functions
// (src/lib/server-fns/people.functions.ts) and the /api/people/export server route call too.
export const peopleRouter = Router()

// GET /api/people/duplicates - Find duplicate people
peopleRouter.get(
  '/duplicates',
  asyncHandler(async (_req, res) => {
    res.json(findDuplicatePeople())
  }),
)

// GET /api/people/export - Export all people as CSV
peopleRouter.get(
  '/export',
  asyncHandler(async (_req, res) => {
    const {filename, csv} = exportPeopleCsv()
    res.setHeader('Content-Type', 'text/csv')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.send(csv)
  }),
)

// GET /api/people - List all with optional search/filter
peopleRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await listPeople(req.query as PeopleListQuery))
  }),
)

// GET /api/people/:id - Get person with groups
peopleRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getPerson(Number(req.params.id)))
  }),
)

// POST /api/people - Create person
peopleRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createPerson(req.body))
  }),
)

// PUT /api/people/:id - Update person
peopleRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updatePerson(Number(req.params.id), req.body))
  }),
)

// DELETE /api/people/:id - Delete person
peopleRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deletePerson(Number(req.params.id)))
  }),
)

// PATCH /api/people/:id/status - Toggle status
peopleRouter.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    res.json(togglePersonStatus(Number(req.params.id)))
  }),
)
