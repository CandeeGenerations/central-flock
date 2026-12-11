import {and, eq, or, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'

// The Home page summary: the Needs Attention feeds. Everything dated (services, events, scheduled
// messages, birthdays) is the Week Ahead's (server/services/week-ahead.ts). Served by the getHome
// server function (src/lib/server-fns/home.functions.ts).

const MONTH_NAMES_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function getHomeSummary() {
  const now = new Date()
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`

  // --- Needs attention feeds (each shows only when count > 0) ---

  // Unsent drafts older than 2 days (don't flag what's being composed now)
  const draftsOlderThan2Days = db
    .select({total: sql<number>`count(*)`})
    .from(schema.drafts)
    .where(sql`${schema.drafts.updatedAt} < datetime('now', '-2 days')`)
    .get()!.total

  // Incomplete devotions this-month-onward (reuse devotions-stats window logic)
  const devotionsIncomplete = db
    .select({total: sql<number>`count(*)`})
    .from(schema.devotions)
    .where(
      and(
        sql`${schema.devotions.date} >= ${monthStart}`,
        or(
          eq(schema.devotions.produced, false),
          eq(schema.devotions.rendered, false),
          eq(schema.devotions.youtube, false),
          eq(schema.devotions.facebookInstagram, false),
          eq(schema.devotions.podcast, false),
        ),
      ),
    )
    .get()!.total

  // RSVP lists whose event is within 7 days and have >=1 no_response entry
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const sevenDaysOut = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  let rsvpsNeedingReplies = 0
  for (const list of db.select().from(schema.rsvpLists).all()) {
    let eventDateStr: string | null = null
    if (list.calendarEventUid) {
      eventDateStr =
        db
          .select({startDate: schema.calendarEvents.startDate})
          .from(schema.calendarEvents)
          .where(
            and(eq(schema.calendarEvents.eventUid, list.calendarEventUid), eq(schema.calendarEvents.recurring, false)),
          )
          .get()?.startDate ?? null
    } else if (list.standaloneDate) {
      eventDateStr = list.standaloneDate
    }
    if (!eventDateStr) continue
    const eventDate = new Date(eventDateStr)
    if (eventDate < todayMidnight || eventDate > sevenDaysOut) continue
    const noResp = db
      .select({total: sql<number>`count(*)`})
      .from(schema.rsvpEntries)
      .where(and(eq(schema.rsvpEntries.rsvpListId, list.id), eq(schema.rsvpEntries.status, 'no_response')))
      .get()!.total
    if (noResp > 0) rsvpsNeedingReplies++
  }

  // Nursery: within ~10 days of month-end and next month not finalized
  let nurseryNextMonthUnfinalized = false
  let nurseryNextMonthLabel: string | null = null
  const lastDayThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  if (lastDayThisMonth - now.getDate() <= 10) {
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    const nm = nextMonth.getMonth() + 1
    const ny = nextMonth.getFullYear()
    const finalSched = db
      .select({id: schema.schedules.id})
      .from(schema.schedules)
      .where(
        and(
          eq(schema.schedules.scheduleType, 'nursery'),
          eq(schema.schedules.month, nm),
          eq(schema.schedules.year, ny),
          eq(schema.schedules.status, 'final'),
        ),
      )
      .get()
    if (!finalSched) {
      nurseryNextMonthUnfinalized = true
      nurseryNextMonthLabel = MONTH_NAMES_FULL[nm - 1]
    }
  }

  return {
    attention: {
      draftsOlderThan2Days,
      rsvpsNeedingReplies,
      nurseryNextMonthUnfinalized,
      nurseryNextMonthLabel,
      devotionsIncomplete,
    },
  }
}
