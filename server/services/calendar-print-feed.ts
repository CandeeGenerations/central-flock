import {and, asc, gte, lte} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {parseEventTitle} from '../lib/calendar-event-title.js'
import {zonedIso} from './events-story/post-time.js'
import {todayIn} from './nursery-day.js'

// Calendar Print Events as Upcoming Events (Upcoming Events page and Home's Week Ahead). Most of the
// church's events are only on the printed calendar, not on the Mac calendar that syncs, so both views
// read them too. Each becomes a calendar-event-shaped row from the pseudo-calendar "Calendar Print":
// its name without the time line, its time read from the title (Eastern), all day when there is none.
// Unconfirmed Events (`* `) are left out. A print Event on the same day as a synced event with the
// same name (one name starting with the other, "Fellowship House" / "Fellowship House Bible Study")
// is left out too, so nothing shows twice.

export const PRINT_CALENDAR_NAME = 'Calendar Print'
const TIME_ZONE = 'America/New_York'

export interface FeedEvent {
  eventUid: string
  title: string
  startDate: string
  endDate: string
  allDay: boolean
  location: string | null
  calendarName: string
  recurring: boolean
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

const wallClock = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/** Eastern wall time of an instant, as minutes since the epoch (read as if it were UTC). */
function wallMinutes(ms: number): number {
  const p = Object.fromEntries(wallClock.formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) / 60_000
}

/**
 * The instant of an Eastern wall time. `zonedIso` takes the offset at noon, which is wrong for times
 * before the 2 am switch on a DST-change day (midnight starts of all-day events), so correct once
 * against the wall time the first guess actually lands on.
 */
function at(date: string, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const guess = Date.parse(zonedIso(date, h, m, TIME_ZONE))
  const [y, mo, d] = date.split('-').map(Number)
  const wanted = Date.UTC(y, mo - 1, d, h, m) / 60_000
  return new Date(guess + (wanted - wallMinutes(guess)) * 60_000).toISOString()
}

/** Print Events whose start falls in [fromIso, toIso), minus those a synced event already covers. */
export function printFeedEvents(fromIso: string, toIso: string, synced: Pick<FeedEvent, 'title' | 'startDate'>[]) {
  const fromDate = todayIn(new Date(fromIso), TIME_ZONE)
  const toDate = todayIn(new Date(toIso), TIME_ZONE)
  const rows = db
    .select()
    .from(schema.calendarPrintEvents)
    .where(and(gte(schema.calendarPrintEvents.date, fromDate), lte(schema.calendarPrintEvents.date, toDate)))
    .orderBy(asc(schema.calendarPrintEvents.date), asc(schema.calendarPrintEvents.sortOrder))
    .all()

  const syncedByDay = new Map<string, string[]>()
  for (const e of synced) {
    const day = todayIn(new Date(e.startDate), TIME_ZONE)
    syncedByDay.set(day, [...(syncedByDay.get(day) ?? []), normalise(e.title)])
  }

  const out: FeedEvent[] = []
  for (const row of rows) {
    const title = parseEventTitle(row.title)
    if (title.unconfirmed || !title.name.trim()) continue
    const name = normalise(title.name)
    const covered = (syncedByDay.get(row.date) ?? []).some((s) => s && (s.startsWith(name) || name.startsWith(s)))
    if (covered) continue

    const allDay = title.start === null
    const startDate = allDay ? at(row.date, '00:00') : at(row.date, title.start!)
    const endDate = allDay
      ? at(addDays(row.date, 1), '00:00')
      : title.end
        ? at(row.date, title.end)
        : new Date(Date.parse(startDate) + 60 * 60_000).toISOString()
    if (startDate < fromIso || startDate >= toIso) continue
    out.push({
      eventUid: `print-${row.id}`,
      title: title.name,
      startDate,
      endDate,
      allDay,
      location: null,
      calendarName: PRINT_CALENDAR_NAME,
      recurring: false,
    })
  }
  return out
}
