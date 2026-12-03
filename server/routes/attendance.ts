import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  attendanceConfig,
  attendanceSeries,
  attendanceSummary,
  correctRecord,
  createRecorder,
  createServiceTime,
  deleteRecorder,
  deleteServiceTime,
  listRecorders,
  listRecords,
  listServiceTimes,
  recordHistory,
  regenerateRecorderToken,
  reorderServiceTimes,
  updateRecorder,
  updateServiceTime,
} from '../services/attendance.js'

// The handlers live in server/services/attendance.ts, which the Attendance server functions
// (src/lib/server-fns/attendance.functions.ts) call too.
export const attendanceRouter = Router()

// --- Service Times ----------------------------------------------------------

attendanceRouter.get(
  '/service-times',
  asyncHandler(async (req, res) => {
    res.json(listServiceTimes(req.query))
  }),
)

attendanceRouter.post(
  '/service-times',
  asyncHandler(async (req, res) => {
    res.status(201).json(createServiceTime(req.body))
  }),
)

attendanceRouter.patch(
  '/service-times/:id',
  asyncHandler(async (req, res) => {
    res.json(updateServiceTime(Number(req.params.id), req.body))
  }),
)

attendanceRouter.post(
  '/service-times/reorder',
  asyncHandler(async (req, res) => {
    res.json(reorderServiceTimes(req.body))
  }),
)

// Hard-delete only when the service time has zero references; otherwise soft-retire via active=false.
attendanceRouter.delete(
  '/service-times/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteServiceTime(Number(req.params.id)))
  }),
)

// --- Records ----------------------------------------------------------------

attendanceRouter.get(
  '/records',
  asyncHandler(async (req, res) => {
    res.json(listRecords(req.query))
  }),
)

attendanceRouter.patch(
  '/records/:id',
  asyncHandler(async (req, res) => {
    res.json(correctRecord(Number(req.params.id), req.body))
  }),
)

// GET /records/:id/history — full change log for a record, newest first.
attendanceRouter.get(
  '/records/:id/history',
  asyncHandler(async (req, res) => {
    res.json(recordHistory(Number(req.params.id)))
  }),
)

// --- Recorders --------------------------------------------------------------

attendanceRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    res.json(attendanceConfig())
  }),
)

attendanceRouter.get(
  '/recorders',
  asyncHandler(async (_req, res) => {
    res.json(listRecorders())
  }),
)

attendanceRouter.post(
  '/recorders',
  asyncHandler(async (req, res) => {
    res.status(201).json(createRecorder(req.body))
  }),
)

attendanceRouter.patch(
  '/recorders/:id',
  asyncHandler(async (req, res) => {
    res.json(updateRecorder(Number(req.params.id), req.body))
  }),
)

// Regenerate token — invalidates the old link, keeps history.
attendanceRouter.post(
  '/recorders/:id/regenerate',
  asyncHandler(async (req, res) => {
    res.json(regenerateRecorderToken(Number(req.params.id)))
  }),
)

// Hard-delete only when the recorder has zero edits; otherwise retire via active=false.
attendanceRouter.delete(
  '/recorders/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteRecorder(Number(req.params.id)))
  }),
)

// --- Chart series and summary tiles -----------------------------------------

attendanceRouter.get(
  '/series',
  asyncHandler(async (req, res) => {
    res.json(attendanceSeries(req.query))
  }),
)

attendanceRouter.get(
  '/summary',
  asyncHandler(async (req, res) => {
    res.json(attendanceSummary(req.query))
  }),
)
