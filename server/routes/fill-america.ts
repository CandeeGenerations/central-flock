import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  changeRosterHousehold,
  createCampaign,
  createHousehold,
  deleteCampaign,
  deleteHousehold,
  fillAmericaSeries,
  fillAmericaSummary,
  getCampaign,
  leaderboard,
  listCampaigns,
  listHouseholds,
  removeRosterEntry,
  reorderHouseholds,
  saveDoorHangers,
  saveRosterEntry,
  saveTracts,
  updateCampaign,
  updateHousehold,
} from '../services/fill-america.js'

// Mounted at /api/fill-america. The handlers live in server/services/fill-america.ts, which the Fill
// America server functions (src/lib/server-fns/fill-america.functions.ts) call too.
export const fillAmericaRouter = Router()

// --- Households -------------------------------------------------------------

fillAmericaRouter.get(
  '/households',
  asyncHandler(async (req, res) => {
    res.json(listHouseholds(req.query))
  }),
)

fillAmericaRouter.post(
  '/households',
  asyncHandler(async (req, res) => {
    res.status(201).json(createHousehold(req.body))
  }),
)

fillAmericaRouter.patch(
  '/households/:id',
  asyncHandler(async (req, res) => {
    res.json(updateHousehold(Number(req.params.id), req.body))
  }),
)

fillAmericaRouter.post(
  '/households/reorder',
  asyncHandler(async (req, res) => {
    res.json(reorderHouseholds(req.body))
  }),
)

// Hard-delete only when the household has never been on a roster; otherwise retire it.
fillAmericaRouter.delete(
  '/households/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteHousehold(Number(req.params.id)))
  }),
)

// --- Campaigns --------------------------------------------------------------

fillAmericaRouter.get(
  '/campaigns',
  asyncHandler(async (_req, res) => {
    res.json(listCampaigns())
  }),
)

fillAmericaRouter.get(
  '/campaigns/:id',
  asyncHandler(async (req, res) => {
    res.json(getCampaign(Number(req.params.id)))
  }),
)

fillAmericaRouter.post(
  '/campaigns',
  asyncHandler(async (req, res) => {
    res.status(201).json(createCampaign(req.body))
  }),
)

fillAmericaRouter.patch(
  '/campaigns/:id',
  asyncHandler(async (req, res) => {
    res.json(updateCampaign(Number(req.params.id), req.body))
  }),
)

fillAmericaRouter.delete(
  '/campaigns/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteCampaign(Number(req.params.id)))
  }),
)

// --- Week + roster + tract writing ------------------------------------------

fillAmericaRouter.put(
  '/campaigns/:id/weeks/:weekNo',
  asyncHandler(async (req, res) => {
    res.json(saveDoorHangers(Number(req.params.id), Number(req.params.weekNo), req.body))
  }),
)

fillAmericaRouter.put(
  '/campaigns/:id/roster/:householdId',
  asyncHandler(async (req, res) => {
    const {created, row} = saveRosterEntry(Number(req.params.id), Number(req.params.householdId), req.body)
    res.status(created ? 201 : 200).json(row)
  }),
)

// Repoint an existing roster row at a different Household, keeping its size, goal and tract reports.
fillAmericaRouter.put(
  '/campaigns/:id/roster/:householdId/household',
  asyncHandler(async (req, res) => {
    res.json(changeRosterHousehold(Number(req.params.id), Number(req.params.householdId), req.body))
  }),
)

fillAmericaRouter.delete(
  '/campaigns/:id/roster/:householdId',
  asyncHandler(async (req, res) => {
    res.json(removeRosterEntry(Number(req.params.id), Number(req.params.householdId)))
  }),
)

fillAmericaRouter.put(
  '/campaigns/:id/tracts',
  asyncHandler(async (req, res) => {
    res.json(saveTracts(Number(req.params.id), req.body))
  }),
)

// --- Dashboard: series, summary, leaderboards -------------------------------

fillAmericaRouter.get(
  '/series',
  asyncHandler(async (req, res) => {
    res.json(fillAmericaSeries(req.query))
  }),
)

fillAmericaRouter.get(
  '/summary',
  asyncHandler(async (req, res) => {
    res.json(fillAmericaSummary(req.query))
  }),
)

fillAmericaRouter.get(
  '/leaderboard',
  asyncHandler(async (req, res) => {
    res.json(leaderboard(req.query))
  }),
)
