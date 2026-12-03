import {Router} from 'express'

import {asyncHandler} from '../lib/route-helpers.js'
import {getCalendarEvents, listAvailableCalendars, syncCalendarNow} from '../services/calendar-events.js'

// The logic lives in server/services/calendar-events.ts, which the Calendar server functions call too.
export const calendarRouter = Router()

// GET /api/calendar/calendars — live list of Calendar.app calendars with colors (used by Settings)
calendarRouter.get(
  '/calendars',
  asyncHandler(async (_req, res) => {
    res.json(await listAvailableCalendars())
  }),
)

// GET /api/calendar/events?days=30 — fetch synced events from DB
calendarRouter.get(
  '/events',
  asyncHandler(async (req, res) => {
    res.json(getCalendarEvents(req.query.days))
  }),
)

// POST /api/calendar/sync — trigger a sync manually
calendarRouter.post(
  '/sync',
  asyncHandler(async (_req, res) => {
    res.json(await syncCalendarNow())
  }),
)
