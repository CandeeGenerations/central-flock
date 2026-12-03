import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {
  applyCalendarPrintDayOverride,
  copyCalendarPrintYear,
  createCalendarPrintEvent,
  deleteCalendarPrintDayOverride,
  deleteCalendarPrintEvent,
  getCalendarPrintHistory,
  getCalendarPrintPage,
  getDefaultSchedule,
  getYearCopyPreview,
  redoCalendarPrint,
  restoreCalendarPrint,
  saveDefaultSchedule,
  undoCalendarPrint,
  updateCalendarPrintEvent,
  updateCalendarPrintPage,
  upsertCalendarPrintDayOverride,
} from '../services/calendar-print.js'

// /api/calendar-print for the legacy entry. The logic lives in server/services/calendar-print.ts,
// which the server functions in src/lib/server-fns/calendar-print.functions.ts call too. Order
// matters: the literal paths come before '/:year/:month'.

export const calendarPrintRouter = Router()

// GET /api/calendar-print/history — the Calendar Print History, newest first (docs/adr/0041).
calendarPrintRouter.get(
  '/history',
  asyncHandler(async (_req, res) => {
    res.json(getCalendarPrintHistory())
  }),
)

calendarPrintRouter.post(
  '/history/undo',
  asyncHandler(async (_req, res) => {
    res.json(undoCalendarPrint())
  }),
)

calendarPrintRouter.post(
  '/history/redo',
  asyncHandler(async (_req, res) => {
    res.json(redoCalendarPrint())
  }),
)

// POST /api/calendar-print/history/:id/restore — roll back every Change after this one.
calendarPrintRouter.post(
  '/history/:id/restore',
  asyncHandler(async (req, res) => {
    res.json(restoreCalendarPrint(Number(req.params.id)))
  }),
)

// GET /api/calendar-print/year-copy/preview?from=2026&to=2027 — what the confirm dialog says.
calendarPrintRouter.get(
  '/year-copy/preview',
  asyncHandler(async (req, res) => {
    res.json(getYearCopyPreview(req.query))
  }),
)

// POST /api/calendar-print/year-copy {from, to} — destructive for the target year; one Change.
calendarPrintRouter.post(
  '/year-copy',
  asyncHandler(async (req, res) => {
    res.json(copyCalendarPrintYear(req.body))
  }),
)

calendarPrintRouter.get(
  '/default-schedule',
  asyncHandler(async (_req, res) => {
    res.json(getDefaultSchedule())
  }),
)

calendarPrintRouter.put(
  '/default-schedule',
  asyncHandler(async (req, res) => {
    res.json(saveDefaultSchedule(req.body))
  }),
)

calendarPrintRouter.put(
  '/events/:id',
  asyncHandler(async (req, res) => {
    res.json(updateCalendarPrintEvent(Number(req.params.id), req.body))
  }),
)

calendarPrintRouter.delete(
  '/events/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteCalendarPrintEvent(Number(req.params.id)))
  }),
)

calendarPrintRouter.get(
  '/:year/:month',
  asyncHandler(async (req, res) => {
    res.json(getCalendarPrintPage(Number(req.params.year), Number(req.params.month)))
  }),
)

calendarPrintRouter.put(
  '/:year/:month',
  asyncHandler(async (req, res) => {
    res.json(updateCalendarPrintPage(Number(req.params.year), Number(req.params.month), req.body))
  }),
)

calendarPrintRouter.post(
  '/:year/:month/events',
  asyncHandler(async (req, res) => {
    res.status(201).json(createCalendarPrintEvent(Number(req.params.year), Number(req.params.month), req.body))
  }),
)

calendarPrintRouter.post(
  '/:year/:month/day-overrides',
  asyncHandler(async (req, res) => {
    const {row, created} = upsertCalendarPrintDayOverride(Number(req.params.year), Number(req.params.month), req.body)
    res.status(created ? 201 : 200).json(row)
  }),
)

// "Apply to all Sundays in May" as one Change.
calendarPrintRouter.post(
  '/:year/:month/day-overrides/apply',
  asyncHandler(async (req, res) => {
    res.json(applyCalendarPrintDayOverride(Number(req.params.year), Number(req.params.month), req.body))
  }),
)

calendarPrintRouter.delete(
  '/day-overrides/:id',
  asyncHandler(async (req, res) => {
    res.json(deleteCalendarPrintDayOverride(Number(req.params.id)))
  }),
)
