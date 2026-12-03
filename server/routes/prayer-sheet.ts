import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  addPrayerSheetEntry,
  addPrayerSheetSunday,
  createPrayerSheetEdition,
  deletePrayerSheetEdition,
  deletePrayerSheetEntry,
  deletePrayerSheetSunday,
  getPrayerSheetEdition,
  getPrayerSheetSettings,
  importPrayerSheetPhoto,
  listPrayerSheetEditionYears,
  listPrayerSheetEditions,
  listPrayerSheetMinistryItems,
  reorderPrayerSheetEntries,
  reorderPrayerSheetSundays,
  replacePrayerSheetMinistryItems,
  updatePrayerSheetEdition,
  updatePrayerSheetEntry,
  updatePrayerSheetSettings,
} from '../services/prayer-sheet.js'

// /api/prayer-sheet for the legacy entry. The logic lives in server/services/prayer-sheet.ts, which
// the server functions in src/lib/server-fns/prayer-sheet.functions.ts call too.

export const prayerSheetRouter = Router()

prayerSheetRouter.get(
  '/editions',
  asyncHandler(async (req, res) => {
    res.json(listPrayerSheetEditions(req.query))
  }),
)

prayerSheetRouter.get(
  '/editions/years',
  asyncHandler(async (_req, res) => {
    res.json(listPrayerSheetEditionYears())
  }),
)

prayerSheetRouter.post(
  '/editions',
  asyncHandler(async (req, res) => {
    res.json(createPrayerSheetEdition(req.body))
  }),
)

prayerSheetRouter.post(
  '/editions/import-photo',
  asyncHandler(async (req, res) => {
    res.json(await importPrayerSheetPhoto(req.body))
  }),
)

prayerSheetRouter.get(
  '/editions/:id',
  asyncHandler(async (req, res) => {
    res.json(getPrayerSheetEdition(Number(req.params.id)))
  }),
)

prayerSheetRouter.patch(
  '/editions/:id',
  asyncHandler(async (req, res) => {
    res.json(updatePrayerSheetEdition(Number(req.params.id), req.body))
  }),
)

prayerSheetRouter.delete(
  '/editions/:id',
  asyncHandler(async (req, res) => {
    res.json(deletePrayerSheetEdition(Number(req.params.id)))
  }),
)

prayerSheetRouter.post(
  '/editions/:id/sundays',
  asyncHandler(async (req, res) => {
    res.json(addPrayerSheetSunday(Number(req.params.id), req.body))
  }),
)

prayerSheetRouter.delete(
  '/sundays/:id',
  asyncHandler(async (req, res) => {
    res.json(deletePrayerSheetSunday(Number(req.params.id)))
  }),
)

prayerSheetRouter.post(
  '/sundays/:id/entries',
  asyncHandler(async (req, res) => {
    res.json(addPrayerSheetEntry(Number(req.params.id), req.body))
  }),
)

prayerSheetRouter.patch(
  '/entries/:id',
  asyncHandler(async (req, res) => {
    res.json(updatePrayerSheetEntry(Number(req.params.id), req.body))
  }),
)

prayerSheetRouter.delete(
  '/entries/:id',
  asyncHandler(async (req, res) => {
    res.json(deletePrayerSheetEntry(Number(req.params.id)))
  }),
)

prayerSheetRouter.patch(
  '/editions/:id/sundays/reorder',
  asyncHandler(async (req, res) => {
    res.json(reorderPrayerSheetSundays(Number(req.params.id), req.body))
  }),
)

prayerSheetRouter.patch(
  '/sundays/:id/entries/reorder',
  asyncHandler(async (req, res) => {
    res.json(reorderPrayerSheetEntries(Number(req.params.id), req.body))
  }),
)

prayerSheetRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    res.json(getPrayerSheetSettings())
  }),
)

prayerSheetRouter.patch(
  '/settings',
  asyncHandler(async (req, res) => {
    res.json(updatePrayerSheetSettings(req.body))
  }),
)

prayerSheetRouter.get(
  '/ministry-items',
  asyncHandler(async (_req, res) => {
    res.json(listPrayerSheetMinistryItems())
  }),
)

prayerSheetRouter.put(
  '/ministry-items',
  asyncHandler(async (req, res) => {
    res.json(replacePrayerSheetMinistryItems(req.body))
  }),
)
