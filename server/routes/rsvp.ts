import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  type CreateRsvpListBody,
  type RsvpEntryUpdate,
  addRsvpEntries,
  bulkUpdateRsvpEntries,
  createRsvpList,
  deleteRsvpEntry,
  deleteRsvpList,
  findMissingRsvpEntries,
  getRsvpList,
  getRsvpListContext,
  listRsvpCalendarEvents,
  listRsvpLists,
  listRsvpNonEntries,
  mergeRsvpLists,
  previewRsvpMerge,
  updateRsvpEntry,
  updateRsvpList,
} from '../services/rsvp.js'

// The handlers live in server/services/rsvp.ts, which the Start server functions
// (src/lib/server-fns/rsvp.functions.ts) call too.
export const rsvpRouter = Router()

// GET /api/rsvp/lists?archived=false|true
rsvpRouter.get(
  '/lists',
  asyncHandler(async (req, res) => {
    res.json(listRsvpLists(req.query as {archived?: string}))
  }),
)

// GET /api/rsvp/lists/:id
rsvpRouter.get(
  '/lists/:id',
  asyncHandler(async (req, res) => {
    res.json(getRsvpList(Number(req.params.id)))
  }),
)

// POST /api/rsvp/lists
rsvpRouter.post(
  '/lists',
  asyncHandler(async (req, res) => {
    res.status(201).json(createRsvpList(req.body as CreateRsvpListBody))
  }),
)

// PATCH /api/rsvp/lists/:id
rsvpRouter.patch(
  '/lists/:id',
  asyncHandler(async (req, res) => {
    res.json(updateRsvpList(Number(req.params.id), req.body as Partial<CreateRsvpListBody>))
  }),
)

// DELETE /api/rsvp/lists/:id
rsvpRouter.delete(
  '/lists/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteRsvpList(Number(req.params.id)))
  }),
)

// POST /api/rsvp/lists/:id/entries — add people (skip duplicates)
rsvpRouter.post(
  '/lists/:id/entries',
  asyncHandler(async (req, res) => {
    res.json(addRsvpEntries(Number(req.params.id), req.body))
  }),
)

// PATCH /api/rsvp/entries/:id
rsvpRouter.patch(
  '/entries/:id',
  asyncHandler(async (req, res) => {
    res.json(updateRsvpEntry(Number(req.params.id), req.body as RsvpEntryUpdate))
  }),
)

// POST /api/rsvp/entries/bulk — bulk update or remove
rsvpRouter.post(
  '/entries/bulk',
  asyncHandler(async (req, res) => {
    res.json(bulkUpdateRsvpEntries(req.body))
  }),
)

// DELETE /api/rsvp/entries/:id
rsvpRouter.delete(
  '/entries/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteRsvpEntry(Number(req.params.id)))
  }),
)

// GET /api/rsvp/lists/:id/non-entries — people not on this list, for the add-person dialog
rsvpRouter.get(
  '/lists/:id/non-entries',
  asyncHandler(async (req, res) => {
    res.json(await listRsvpNonEntries(Number(req.params.id), req.query))
  }),
)

// GET /api/rsvp/lists/:id/context — compose-page context (event meta + first token + URL base)
rsvpRouter.get(
  '/lists/:id/context',
  asyncHandler(async (req, res) => {
    res.json(getRsvpListContext(Number(req.params.id)))
  }),
)

// POST /api/rsvp/lists/:id/missing-entries — given recipient IDs, return which are not on the list
rsvpRouter.post(
  '/lists/:id/missing-entries',
  asyncHandler(async (req, res) => {
    res.json(findMissingRsvpEntries(Number(req.params.id), req.body))
  }),
)

// POST /api/rsvp/lists/merge/preview
rsvpRouter.post(
  '/lists/merge/preview',
  asyncHandler(async (req, res) => {
    res.json(previewRsvpMerge(req.body))
  }),
)

// POST /api/rsvp/lists/merge
rsvpRouter.post(
  '/lists/merge',
  asyncHandler(async (req, res) => {
    res.json(mergeRsvpLists(req.body))
  }),
)

// GET /api/rsvp/calendar-events?days=120 — synced calendar events for the create dialog picker
rsvpRouter.get(
  '/calendar-events',
  asyncHandler(async (req, res) => {
    res.json(listRsvpCalendarEvents(req.query))
  }),
)
