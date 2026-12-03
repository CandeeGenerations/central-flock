import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  createDepartment,
  deleteDepartment,
  listDepartments,
  listYears,
  quarterGrid,
  reorderDepartments,
  saveCount,
  sundaySchoolSeries,
  sundaySchoolSummary,
  updateDepartment,
} from '../services/sunday-school-stats.js'

// Mounted at /api/sunday-school-stats. The handlers live in server/services/sunday-school-stats.ts,
// which the Sunday School stats server functions (src/lib/server-fns/sunday-school-stats.functions.ts)
// call too. Per-Department children's counts, never the usher's Service Record; see ADR 0031.
export const sundaySchoolStatsRouter = Router()

// --- Departments ------------------------------------------------------------

sundaySchoolStatsRouter.get(
  '/departments',
  asyncHandler(async (req, res) => {
    res.json(listDepartments(req.query))
  }),
)

sundaySchoolStatsRouter.post(
  '/departments',
  asyncHandler(async (req, res) => {
    res.status(201).json(createDepartment(req.body))
  }),
)

sundaySchoolStatsRouter.patch(
  '/departments/:id',
  asyncHandler(async (req, res) => {
    res.json(updateDepartment(Number(req.params.id), req.body))
  }),
)

sundaySchoolStatsRouter.post(
  '/departments/reorder',
  asyncHandler(async (req, res) => {
    res.json(reorderDepartments(req.body))
  }),
)

// Hard-delete only when the department has zero counts; otherwise retire it.
sundaySchoolStatsRouter.delete(
  '/departments/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteDepartment(Number(req.params.id)))
  }),
)

// --- Years, quarter grid, counts --------------------------------------------

sundaySchoolStatsRouter.get(
  '/years',
  asyncHandler(async (_req, res) => {
    res.json(listYears())
  }),
)

sundaySchoolStatsRouter.get(
  '/grid',
  asyncHandler(async (req, res) => {
    res.json(quarterGrid(req.query))
  }),
)

sundaySchoolStatsRouter.put(
  '/counts',
  asyncHandler(async (req, res) => {
    res.json(saveCount(req.body))
  }),
)

// --- Chart series and summary tiles -----------------------------------------

sundaySchoolStatsRouter.get(
  '/series',
  asyncHandler(async (req, res) => {
    res.json(sundaySchoolSeries(req.query))
  }),
)

sundaySchoolStatsRouter.get(
  '/summary',
  asyncHandler(async (req, res) => {
    res.json(sundaySchoolSummary(req.query))
  }),
)
