import {and, asc, desc, eq, gte, inArray, lt, lte, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {printFeedEvents} from './calendar-print-feed.js'
import {findDoubleBookings} from './double-booking.js'
import {eventTypeResolver, listEventTypes} from './event-types.js'
import {workerDisplayName} from './nursery-workers.js'
import {getSetting} from './settings.js'
import {specialMusicServiceTimeIds} from './special-music-cells.js'

// The Week Ahead (CONTEXT.md → Week Ahead): Home's next seven days. It reads what the other features
// store and owns no data. Dates are the browser's local dates; calendar events and scheduled messages
// are stored as instants, so the browser also sends the window's start and end as instants.

export interface WeekAheadInput {
  /** The first day, 'YYYY-MM-DD' in the browser's time zone (today, or a later week when paging). */
  start: string
  /** Local midnight at the start of `start`, and seven days later, as ISO instants. */
  from: string
  to: string
}

export interface WeekSong {
  /** "B #324", or '' for a song in neither hymnal. */
  ref: string
  title: string
}

export interface WeekService {
  date: string
  /** 'HH:MM', or null for a one-off service with no time. */
  time: string | null
  name: string
  serviceTimeId: number | null
  /** False when the Music Schedule marks the service as not meeting that week. */
  meeting: boolean
  /** The week's Music Schedule, or null when that week has none yet. */
  musicScheduleId: number | null
  /** The service's own Service Order in that Music Schedule, which the service card opens; null when it has none. */
  musicServiceId: number | null
  /** The service's songs in order; null when there is no Music Schedule for the week. */
  songs: WeekSong[] | null
  /** Kind and performers, never the song (Tyler, 2026-12-10). */
  /** A Special on a Special Music Schedule (the schedule it's on, which the Week Ahead links to). */
  special: {id: number; scheduleId: number; type: string; performers: string[]; doubleBooked: boolean} | null
  /** Who is in the nursery, from the month's Nursery Schedule; null when no schedule covers it. */
  nursery: {scheduleId: number; workers: string[]} | null
  /** Whether this Service Time has a nursery at all (Document Settings → Nursery). */
  hasNursery: boolean
}

export interface WeekCelebration {
  personId: number
  name: string
  date: string
  kind: 'birthday' | 'anniversary'
  /** The age turned or years married, when the year is known. */
  count: number | null
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function dayOfWeek(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay()
}

function hymnRef(book: string | null, number: number | null): string {
  if (!book || number == null) return ''
  return `${book === 'silver' ? 'S' : 'B'} #${number}`
}

function titleCase(text: string): string {
  return text.toLowerCase().replace(/(^|\s)([a-z])/g, (_, s: string, c: string) => s + c.toUpperCase())
}

export function validateWeekAheadInput(data: Record<string, unknown>): WeekAheadInput {
  const {start, from, to} = data
  if (typeof start !== 'string' || !ISO_DATE.test(start)) throw new Error('Invalid input: start')
  if (typeof from !== 'string' || Number.isNaN(Date.parse(from))) throw new Error('Invalid input: from')
  if (typeof to !== 'string' || Number.isNaN(Date.parse(to))) throw new Error('Invalid input: to')
  return {start, from, to}
}

export function getWeekAhead(input: WeekAheadInput) {
  const days = Array.from({length: 7}, (_, i) => addDays(input.start, i))

  return {
    days,
    services: weekServices(days),
    ...calendarEvents(input.from, input.to),
    scheduledMessages: scheduledMessages(input.from, input.to),
    celebrations: celebrations(days),
  }
}

// --- Services ----------------------------------------------------------------------------------

function weekServices(days: string[]): WeekService[] {
  const start = days[0]
  const end = days[6]
  const times = db.select().from(schema.serviceTimes).all()
  const timeById = new Map(times.map((t) => [t.id, t]))
  const nurseryTimes = new Set(
    db
      .select({id: schema.nurseryServiceConfig.serviceTimeId})
      .from(schema.nurseryServiceConfig)
      .all()
      .map((r) => r.id),
  )

  // Music Schedule services in the window: they carry per-week time, label and "not meeting".
  const msServices = db
    .select({service: schema.musicScheduleServices, weekId: schema.musicSchedules.id})
    .from(schema.musicScheduleServices)
    .innerJoin(schema.musicSchedules, eq(schema.musicSchedules.id, schema.musicScheduleServices.musicScheduleId))
    .where(and(gte(schema.musicScheduleServices.date, start), lte(schema.musicScheduleServices.date, end)))
    .orderBy(asc(schema.musicScheduleServices.date), asc(schema.musicScheduleServices.sortOrder))
    .all()
  // Weeks that have a Music Schedule: a service on one of their dates without its own row there
  // still belongs to a week that has music planned.
  const weeksByStart = new Map(
    db
      .select({id: schema.musicSchedules.id, weekStart: schema.musicSchedules.weekStart})
      .from(schema.musicSchedules)
      .where(and(gte(schema.musicSchedules.weekStart, addDays(start, -6)), lte(schema.musicSchedules.weekStart, end)))
      .all()
      .map((w) => [w.weekStart, w.id]),
  )
  const weekFor = (date: string) => weeksByStart.get(addDays(date, -dayOfWeek(date))) ?? null

  const songsByService = new Map<number, WeekSong[]>()
  const serviceIds = msServices.map((r) => r.service.id)
  if (serviceIds.length > 0) {
    const lines = db
      .select({line: schema.musicScheduleLines, hymn: schema.hymns})
      .from(schema.musicScheduleLines)
      .leftJoin(schema.hymns, eq(schema.hymns.id, schema.musicScheduleLines.hymnId))
      .where(and(inArray(schema.musicScheduleLines.serviceId, serviceIds), eq(schema.musicScheduleLines.kind, 'song')))
      .orderBy(asc(schema.musicScheduleLines.serviceId), asc(schema.musicScheduleLines.sortOrder))
      .all()
    for (const {line, hymn} of lines) {
      const title =
        line.text.trim() || line.freeSongTitle?.trim() || (hymn?.title ? titleCase(hymn.title) : '') || 'Untitled'
      const list = songsByService.get(line.serviceId) ?? []
      list.push({ref: hymnRef(hymn?.book ?? null, hymn?.number ?? null), title})
      songsByService.set(line.serviceId, list)
    }
  }

  const services: WeekService[] = []
  const seen = new Set<string>()
  const key = (date: string, serviceTimeId: number | null, name: string) => `${date}|${serviceTimeId ?? name}`

  for (const {service, weekId} of msServices) {
    const st = service.serviceTimeId ? timeById.get(service.serviceTimeId) : undefined
    const name = service.name.trim() || st?.name || 'Service'
    seen.add(key(service.date, service.serviceTimeId, name))
    services.push({
      date: service.date,
      time: service.time ?? st?.time ?? null,
      name,
      serviceTimeId: service.serviceTimeId,
      meeting: service.meeting,
      musicScheduleId: weekId,
      musicServiceId: service.id,
      songs: songsByService.get(service.id) ?? [],
      special: null,
      nursery: null,
      hasNursery: !!service.serviceTimeId && nurseryTimes.has(service.serviceTimeId),
    })
  }

  // Every active Service Time on its weekday, where the Music Schedule didn't already list it.
  for (const date of days) {
    for (const st of times) {
      if (!st.active || st.dayOfWeek !== dayOfWeek(date) || seen.has(key(date, st.id, st.name))) continue
      seen.add(key(date, st.id, st.name))
      const weekId = weekFor(date)
      services.push({
        date,
        time: st.time,
        name: st.name,
        serviceTimeId: st.id,
        meeting: true,
        musicScheduleId: weekId,
        musicServiceId: null,
        songs: weekId ? [] : null,
        special: null,
        nursery: null,
        hasNursery: nurseryTimes.has(st.id),
      })
    }
  }

  // Specials come from the Special Music Schedules: a Special counts when a schedule's dates and
  // Service Times cover it, the way that schedule shows it. Onto its service, or a one-off service.
  const specialSchedules = db
    .select({id: schema.schedules.id, from: schema.schedules.scopeStart, to: schema.schedules.scopeEnd})
    .from(schema.schedules)
    .where(
      and(
        eq(schema.schedules.scheduleType, 'special_music'),
        lte(schema.schedules.scopeStart, end),
        gte(schema.schedules.scopeEnd, start),
      ),
    )
    .orderBy(desc(schema.schedules.id))
    .all()
  const specialTimes = new Set(specialSchedules.length ? specialMusicServiceTimeIds() : [])
  const scheduleFor = (date: string) => specialSchedules.find((s) => s.from! <= date && date <= s.to!)?.id
  const specials = db
    .select()
    .from(schema.specialMusic)
    .where(and(gte(schema.specialMusic.date, start), lte(schema.specialMusic.date, end)))
    .all()
    .filter((sm) => sm.serviceTimeId != null && specialTimes.has(sm.serviceTimeId) && scheduleFor(sm.date))
  const performers = specials.length
    ? db
        .select({
          specialMusicId: schema.specialMusicPerformers.specialMusicId,
          displayName: schema.specialMusicPerformers.displayName,
          firstName: schema.people.firstName,
          lastName: schema.people.lastName,
        })
        .from(schema.specialMusicPerformers)
        .innerJoin(schema.people, eq(schema.people.id, schema.specialMusicPerformers.personId))
        .where(
          inArray(
            schema.specialMusicPerformers.specialMusicId,
            specials.map((s) => s.id),
          ),
        )
        .orderBy(asc(schema.specialMusicPerformers.ordering))
        .all()
    : []
  const doubleBooked = new Set(findDoubleBookings({from: start, to: end}).map((d) => d.specialMusicId))
  for (const sm of specials) {
    const names = [
      ...performers
        .filter((p) => p.specialMusicId === sm.id)
        .map((p) => p.displayName?.trim() || [p.firstName, p.lastName].filter(Boolean).join(' ')),
      ...parseGuests(sm.guestPerformers),
    ]
    const special = {
      id: sm.id,
      scheduleId: scheduleFor(sm.date)!,
      type: sm.type,
      performers: names,
      doubleBooked: doubleBooked.has(sm.id),
    }
    const name = sm.serviceLabel?.trim() || 'Service'
    const target = services.find((s) =>
      sm.serviceTimeId
        ? s.date === sm.date && s.serviceTimeId === sm.serviceTimeId
        : s.date === sm.date && s.name === name,
    )
    if (target) target.special = special
    else
      services.push({
        date: sm.date,
        time: sm.serviceTimeId ? (timeById.get(sm.serviceTimeId)?.time ?? null) : null,
        name: sm.serviceTimeId ? (timeById.get(sm.serviceTimeId)?.name ?? name) : name,
        serviceTimeId: sm.serviceTimeId,
        meeting: true,
        musicScheduleId: weekFor(sm.date),
        musicServiceId: null,
        songs: weekFor(sm.date) ? [] : null,
        special,
        nursery: null,
        hasNursery: false,
      })
  }

  // Nursery: each month that has a Nursery Schedule fills its services' workers.
  const assignments = db
    .select({
      scheduleId: schema.nurseryAssignments.scheduleId,
      date: schema.nurseryAssignments.date,
      serviceTimeId: schema.nurseryAssignments.serviceTimeId,
      slot: schema.nurseryAssignments.slot,
      override: schema.nurseryWorkers.name,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
    })
    .from(schema.nurseryAssignments)
    .leftJoin(schema.nurseryWorkers, eq(schema.nurseryWorkers.id, schema.nurseryAssignments.workerId))
    .leftJoin(schema.people, eq(schema.people.id, schema.nurseryWorkers.personId))
    .where(and(gte(schema.nurseryAssignments.date, start), lte(schema.nurseryAssignments.date, end)))
    .orderBy(asc(schema.nurseryAssignments.slot))
    .all()
  for (const a of assignments) {
    const target = services.find((s) => s.date === a.date && s.serviceTimeId === a.serviceTimeId)
    if (!target) continue
    target.nursery ??= {scheduleId: a.scheduleId, workers: []}
    if (a.firstName != null || a.lastName != null || a.override)
      target.nursery.workers.push(workerDisplayName(a.override, a.firstName, a.lastName))
  }

  const sortTime = (s: WeekService) => s.time ?? '99:99'
  return services.sort((a, b) => a.date.localeCompare(b.date) || sortTime(a).localeCompare(sortTime(b)))
}

function parseGuests(raw: string): string[] {
  try {
    const list: unknown = JSON.parse(raw)
    return Array.isArray(list) ? list.filter((g): g is string => typeof g === 'string' && g.trim() !== '') : []
  } catch {
    return []
  }
}

// --- Calendar events and scheduled messages ----------------------------------------------------

function calendarEvents(from: string, to: string) {
  let events: {
    id: string
    title: string
    startDate: string
    allDay: boolean
    location: string | null
    calendarName: string
    recurring: boolean
    /** The event's Event Type (server/services/event-types.ts), set by a title word or a hand pick. */
    typeName: string | null
    typeColor: string | null
  }[] = []
  let calendarColors: Record<string, string> = {}
  try {
    const rawNames = getSetting('churchCalendarNames')
    const calendarNames: string[] = rawNames ? JSON.parse(rawNames) : []
    if (calendarNames.length > 0) {
      const types = listEventTypes()
      const typesById = new Map(types.map((t) => [t.id, t]))
      const typeOf = eventTypeResolver(types)
      const synced = db
        .select()
        .from(schema.calendarEvents)
        .where(
          and(
            inArray(schema.calendarEvents.calendarName, calendarNames),
            gte(schema.calendarEvents.startDate, from),
            lt(schema.calendarEvents.startDate, to),
          ),
        )
        .orderBy(schema.calendarEvents.startDate)
        .all()
      // The Calendar Print's Events too (calendar-print-feed.ts), as on Upcoming Events.
      events = [...synced, ...printFeedEvents(from, to, synced)]
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .map((r) => ({
          id: r.eventUid,
          title: r.title,
          startDate: r.startDate,
          allDay: r.allDay,
          location: r.location,
          calendarName: r.calendarName,
          recurring: r.recurring,
          ...((t) => ({typeName: t?.name ?? null, typeColor: t?.color ?? null}))(typesById.get(typeOf(r).typeId ?? -1)),
        }))
    }
    const rawColors = getSetting('calendarColors')
    calendarColors = rawColors ? JSON.parse(rawColors) : {}
  } catch {
    // A bad setting never breaks Home: the week shows without events.
  }
  return {events, calendarColors}
}

function scheduledMessages(from: string, to: string) {
  // scheduled_at is stored as 'YYYY-MM-DD HH:MM:SS' (UTC, server/services/messages.ts), so the bounds are
  // put in that form before SQLite compares them as text. Never before now: a message due earlier today is
  // already sending or sent.
  const stored = (iso: string) => new Date(iso).toISOString().replace('T', ' ').slice(0, 19)
  const now = stored(new Date().toISOString())
  from = stored(from)
  to = stored(to)
  return db
    .select({
      id: schema.messages.id,
      scheduledAt: schema.messages.scheduledAt,
      totalRecipients: schema.messages.totalRecipients,
      preview: schema.messages.renderedPreview,
    })
    .from(schema.messages)
    .where(
      and(
        eq(schema.messages.status, 'scheduled'),
        sql`${schema.messages.scheduledAt} is not null`,
        gte(schema.messages.scheduledAt, from > now ? from : now),
        lt(schema.messages.scheduledAt, to),
      ),
    )
    .orderBy(schema.messages.scheduledAt)
    .all()
    .map((m) => ({...m, scheduledAt: m.scheduledAt!}))
}

// --- Birthdays and anniversaries ---------------------------------------------------------------

function celebrations(days: string[]): WeekCelebration[] {
  // month-day → the date in the window (a window can cross New Year).
  const byMonthDay = new Map(days.map((d) => [d.slice(5), d]))
  // Feb 29 falls on Mar 1 in other years, as it did on the old Home cards.
  for (const d of days) {
    const year = Number(d.slice(0, 4))
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
    if (d.slice(5) === '03-01' && !leap) byMonthDay.set('02-29', d)
  }
  const out: WeekCelebration[] = []
  const people = db
    .select({
      id: schema.people.id,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
      birthMonth: schema.people.birthMonth,
      birthDay: schema.people.birthDay,
      birthYear: schema.people.birthYear,
      anniversaryMonth: schema.people.anniversaryMonth,
      anniversaryDay: schema.people.anniversaryDay,
      anniversaryYear: schema.people.anniversaryYear,
    })
    .from(schema.people)
    .all()
  const md = (m: number | null, d: number | null) =>
    m == null || d == null ? null : `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  for (const p of people) {
    const name = [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Unknown'
    const birthday = byMonthDay.get(md(p.birthMonth, p.birthDay) ?? '')
    if (birthday)
      out.push({
        personId: p.id,
        name,
        date: birthday,
        kind: 'birthday',
        count: p.birthYear ? Number(birthday.slice(0, 4)) - p.birthYear : null,
      })
    const anniversary = byMonthDay.get(md(p.anniversaryMonth, p.anniversaryDay) ?? '')
    if (anniversary)
      out.push({
        personId: p.id,
        name,
        date: anniversary,
        kind: 'anniversary',
        count: p.anniversaryYear ? Number(anniversary.slice(0, 4)) - p.anniversaryYear : null,
      })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
}

export type WeekAhead = ReturnType<typeof getWeekAhead>
