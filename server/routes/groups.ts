import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  type NonMembersQuery,
  addGroupMembers,
  createGroup,
  deleteGroup,
  duplicateGroup,
  exportGroupCsv,
  getGroup,
  listGroups,
  listNonMembers,
  removeGroupMembers,
  updateGroup,
} from '../services/groups.js'

// The handlers live in server/services/groups.ts, which the Start server functions
// (src/lib/server-fns/groups.functions.ts) and the /api/groups/:id/export server route call too.
export const groupsRouter = Router()

// GET /api/groups - List all with member counts
groupsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(listGroups())
  }),
)

// GET /api/groups/:id/export - Export group members as CSV
groupsRouter.get(
  '/:id/export',
  asyncHandler(async (req, res) => {
    const {filename, csv} = exportGroupCsv(Number(req.params.id))
    res.setHeader('Content-Type', 'text/csv')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.send(csv)
  }),
)

// GET /api/groups/:id - Get group with members
groupsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(getGroup(Number(req.params.id)))
  }),
)

// POST /api/groups - Create group
groupsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    res.status(201).json(createGroup(req.body))
  }),
)

// PUT /api/groups/:id - Update group
groupsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(updateGroup(Number(req.params.id), req.body))
  }),
)

// POST /api/groups/:id/duplicate - Duplicate group with members
groupsRouter.post(
  '/:id/duplicate',
  asyncHandler(async (req, res) => {
    res.status(201).json(duplicateGroup(Number(req.params.id)))
  }),
)

// DELETE /api/groups/:id - Delete group
groupsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteGroup(Number(req.params.id)))
  }),
)

// POST /api/groups/:id/members - Add people to group
groupsRouter.post(
  '/:id/members',
  asyncHandler(async (req, res) => {
    const {personIds} = req.body as {personIds: number[]}
    res.json(addGroupMembers(Number(req.params.id), personIds))
  }),
)

// DELETE /api/groups/:id/members - Remove people from group
groupsRouter.delete(
  '/:id/members',
  asyncHandler(async (req, res) => {
    const {personIds} = req.body as {personIds: number[]}
    res.json(removeGroupMembers(Number(req.params.id), personIds))
  }),
)

// GET /api/groups/:id/non-members - Get people not in this group
groupsRouter.get(
  '/:id/non-members',
  asyncHandler(async (req, res) => {
    res.json(await listNonMembers(Number(req.params.id), req.query as NonMembersQuery))
  }),
)
