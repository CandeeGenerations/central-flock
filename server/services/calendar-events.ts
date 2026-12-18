import {and, gte, inArray, lte} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {fetchAvailableCalendars} from '../lib/mac-bridge.js'
import {syncCalendarEvents} from './calendar-sync.js'
import {eventTypeResolver, listEventTypes} from './event-types.js'
import {getSetting} from './settings.js'

// The Calendar page and the Settings calendar picker. Served by the Calendar server functions
// (src/lib/server-fns/calendar.functions.ts). Events
// come from the synced copy in the database (calendar-sync.ts), never live from the Mac.

function parseJsonSetting<T>(key: string, fallback: T): T {
  const raw = getSetting(key)
  try {
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** GET /api/calendar/calendars: the Mac's calendars with their colours (empty in a sandbox). */
export async function listAvailableCalendars() {
  try {
    const calendars = await fetchAvailableCalendars()
    return {calendars}
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('Error fetching available calendars:', message)
    throw new HttpError(500, message)
  }
}

/** GET /api/calendar/events?days=30: synced events from the configured calendars, 1–365 days ahead. */
export function getCalendarEvents(daysParam: unknown) {
  const days = Math.min(Math.max(Number(daysParam) || 30, 1), 365)

  const calendarNames = parseJsonSetting<string[]>('churchCalendarNames', [])
  if (calendarNames.length === 0) {
    throw new HttpError(400, 'No calendars configured. Select calendars in Settings → Church Calendars.', {
      unconfigured: true,
    })
  }

  const nowIso = new Date().toISOString()
  const futureIso = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()

  const rows = db
    .select()
    .from(schema.calendarEvents)
    .where(
      and(
        inArray(schema.calendarEvents.calendarName, calendarNames),
        gte(schema.calendarEvents.startDate, nowIso),
        lte(schema.calendarEvents.startDate, futureIso),
      ),
    )
    .orderBy(schema.calendarEvents.startDate)
    .all()

  const eventTypes = listEventTypes()
  const typeOf = eventTypeResolver(eventTypes)
  const events = rows.map((r) => ({
    ...typeOf(r),
    id: r.eventUid,
    title: r.title,
    startDate: r.startDate,
    endDate: r.endDate,
    allDay: r.allDay,
    location: r.location,
    calendarName: r.calendarName,
    recurring: r.recurring,
  }))

  const missing = parseJsonSetting<string[]>('calendarSyncMissing', [])
  const calendarColors = parseJsonSetting<Record<string, string>>('calendarColors', {})
  const lastSyncedAt = getSetting('calendarLastSyncedAt') || null
  const lastSyncError = getSetting('calendarLastSyncError') || null

  return {events, eventTypes, calendarNames, missing, calendarColors, lastSyncedAt, lastSyncError}
}

/**
 * POST /api/calendar/sync: sync now. A failed sync answers 500 with the sync result as the body
 * (Express) and its error as the message.
 */
export async function syncCalendarNow() {
  const result = await syncCalendarEvents()
  if (!result.ok) throw new HttpError(500, result.error || 'Server unreachable', {...result})
  return {...result, lastSyncedAt: getSetting('calendarLastSyncedAt') || null}
}
