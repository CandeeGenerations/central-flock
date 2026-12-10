import {and, asc, eq, gte, inArray, lte} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {parseEventTitle} from '../lib/calendar-event-title.js'
import {badRequest, notFound} from '../lib/http-error.js'
import {byBot} from './calendar-print-history.js'
import {createCalendarPrintEvent, deleteCalendarPrintEvent, updateCalendarPrintEvent} from './calendar-print.js'
import {isIsoDate, todayIn} from './nursery-day.js'

// Calendar Print for Bots (plans/central-flock-mcp.md decisions 24, 25 and 28). Reads give each Event
// with its time read out of the title and a stamp a Bot writes on its copy in another calendar, so it
// can keep that copy in step. Writes go through the same Calendar Print services as the editor, so each
// is one undoable Change, worded with the Bot's name. Bots touch Events only.

type EventRow = typeof schema.calendarPrintEvents.$inferSelect

export interface BotCalendarEvent {
  id: number
  date: string // YYYY-MM-DD
  /** The title exactly as printed, line breaks included. */
  title: string
  /** The name alone: no `* ` mark, no time. */
  name: string
  unconfirmed: boolean
  bold: boolean
  allDay: boolean
  /** The time as printed ("10 am - 2 pm"), or null when all-day. */
  time: string | null
  /** 24-hour "HH:MM", when the title gives a time. */
  start: string | null
  end: string | null
  /** Opens the Event's month in Central Flock. */
  link: string
  /** Put this in the copy's notes; it is how a later run finds the copy again. */
  stamp: string
}

const MAX_RANGE_DAYS = 400
const DEFAULT_RANGE_DAYS = 90
export const MAX_LOOKUP_IDS = 200

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

function dayCount(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400_000)
}

export function eventLink(origin: string, date: string): string {
  return `${origin}/calendar/print?month=${date.slice(0, 7)}`
}

/** The stamp a Bot writes in a copied Event's notes: "Central Flock event 123 · <link>". */
export function eventStamp(origin: string, row: Pick<EventRow, 'id' | 'date'>): string {
  return `Central Flock event ${row.id} · ${eventLink(origin, row.date)}`
}

export function toBotEvent(origin: string, row: EventRow): BotCalendarEvent {
  const title = parseEventTitle(row.title)
  return {
    id: row.id,
    date: row.date,
    title: row.title,
    name: title.name,
    unconfirmed: title.unconfirmed,
    bold: row.style === 'bold',
    allDay: title.start === null,
    time: title.timeText,
    start: title.start,
    end: title.end,
    link: eventLink(origin, row.date),
    stamp: eventStamp(origin, row),
  }
}

/** Events from `from` to `to` (inclusive), oldest first. Defaults: today (Eastern) and 90 days on. */
export function listEventsForBot(
  origin: string,
  input: {from?: string; to?: string; includeUnconfirmed?: boolean},
  now = new Date(),
): {from: string; to: string; events: BotCalendarEvent[]} {
  const from = input.from ?? todayIn(now)
  const to = input.to ?? addDays(from, DEFAULT_RANGE_DAYS)
  if (!isIsoDate(from) || !isIsoDate(to)) throw badRequest('Dates must be YYYY-MM-DD')
  if (to < from) throw badRequest('`to` is before `from`')
  if (dayCount(from, to) > MAX_RANGE_DAYS) throw badRequest(`At most ${MAX_RANGE_DAYS} days at a time`)
  const rows = db
    .select()
    .from(schema.calendarPrintEvents)
    .where(and(gte(schema.calendarPrintEvents.date, from), lte(schema.calendarPrintEvents.date, to)))
    .orderBy(
      asc(schema.calendarPrintEvents.date),
      asc(schema.calendarPrintEvents.sortOrder),
      asc(schema.calendarPrintEvents.id),
    )
    .all()
  const events = rows.map((row) => toBotEvent(origin, row))
  return {from, to, events: input.includeUnconfirmed ? events : events.filter((e) => !e.unconfirmed)}
}

/** Each stamped id as its Event now, or `removed` when it is gone, in the order asked. */
export function lookupEventsForBot(
  origin: string,
  ids: number[],
): {results: ({id: number; removed: false; event: BotCalendarEvent} | {id: number; removed: true})[]} {
  if (ids.length > MAX_LOOKUP_IDS) throw badRequest(`At most ${MAX_LOOKUP_IDS} ids at a time`)
  const rows = ids.length
    ? db.select().from(schema.calendarPrintEvents).where(inArray(schema.calendarPrintEvents.id, ids)).all()
    : []
  const byId = new Map(rows.map((r) => [r.id, r]))
  return {
    results: ids.map((id) => {
      const row = byId.get(id)
      return row ? {id, removed: false as const, event: toBotEvent(origin, row)} : {id, removed: true as const}
    }),
  }
}

function withMark(title: string, unconfirmed: boolean | undefined): string {
  if (unconfirmed === undefined) return title
  const bare = title.replace(/^\s*\*\s*/, '')
  return unconfirmed ? `* ${bare}` : bare
}

function rowOf(id: number): EventRow {
  const row = db.select().from(schema.calendarPrintEvents).where(eq(schema.calendarPrintEvents.id, id)).get()
  if (!row) throw notFound('Event not found')
  return row
}

export function createEventForBot(
  origin: string,
  botName: string,
  input: {date: string; title: string; bold?: boolean; unconfirmed?: boolean},
): BotCalendarEvent {
  if (!isIsoDate(input.date)) throw badRequest('date must be YYYY-MM-DD')
  const [year, month] = input.date.split('-').map(Number)
  const created = byBot(botName, () =>
    createCalendarPrintEvent(year, month, {
      date: input.date,
      title: withMark(input.title, input.unconfirmed),
      style: input.bold ? 'bold' : 'regular',
    }),
  )
  return toBotEvent(origin, rowOf(created.id))
}

export function updateEventForBot(
  origin: string,
  botName: string,
  input: {id: number; date?: string; title?: string; bold?: boolean; unconfirmed?: boolean},
): {before: BotCalendarEvent; event: BotCalendarEvent} {
  const existing = rowOf(input.id)
  const before = toBotEvent(origin, existing)
  const title =
    input.title !== undefined || input.unconfirmed !== undefined
      ? withMark(
          input.title ?? existing.title,
          input.unconfirmed ?? (input.title === undefined ? undefined : before.unconfirmed),
        )
      : undefined
  byBot(botName, () =>
    updateCalendarPrintEvent(input.id, {
      date: input.date,
      title,
      style: input.bold === undefined ? undefined : input.bold ? 'bold' : 'regular',
    }),
  )
  return {before, event: toBotEvent(origin, rowOf(input.id))}
}

export function deleteEventForBot(origin: string, botName: string, id: number): BotCalendarEvent {
  const before = toBotEvent(origin, rowOf(id))
  byBot(botName, () => deleteCalendarPrintEvent(id))
  return before
}
