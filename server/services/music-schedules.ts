import {and, asc, desc, eq, gt, like, ne, or, sql} from 'drizzle-orm'

import {
  type MusicBoothSlot,
  assignEpisodeNumbers,
  boothLineStale,
  dayOfWeek,
  draftBoothLine,
  serviceDateFor,
  weekBounds,
  weekLabel,
  weekStartFor,
  weekWarnings,
  yearOf,
} from '../../src/lib/music-schedule-core.js'
import {db, schema} from '../db/index.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'
import {
  type LineInput,
  WeekExistsError,
  boothLinesFor,
  copyOrder,
  createWeek,
  highestEpisodeByYear,
  insertLines,
  linesFor,
  readDefaultOrders,
  readHeadings,
  readJson,
  readSetting,
  replaceLines,
  servicesFor,
  touch,
  weekWithSchedule,
} from './music-schedule-store.js'

// /api/schedules/music: the Music Schedule's weeks, services, orders and Sound Booth lines. The
// Express router (server/routes/music-schedules.ts) and the server functions
// (src/lib/server-fns/music-schedules.functions.ts) both call these. Each takes the path parameters,
// the query or the JSON body as Express parsed them, and returns the response body or throws an
// HttpError with the status and message the route answered with. See CONTEXT.md → Music Schedule.

type Body = Record<string, unknown>
type Query = Record<string, unknown>

const BOOTH_SLOTS = new Set<string>(schema.musicBoothSlots)

/** A footer block as Settings stores it (MusicFooterBlock in src/lib/music-schedule-api.ts). */
interface FooterBlock {
  kind: 'quote' | 'note' | 'spacer'
  text: string
  bold?: boolean
}

/** A service by id, only if it belongs to the given week. */
function serviceInWeek(weekId: number, serviceId: number) {
  const service = db
    .select()
    .from(schema.musicScheduleServices)
    .where(eq(schema.musicScheduleServices.id, serviceId))
    .get()
  return service && service.musicScheduleId === weekId ? service : undefined
}

/** The week and one of its services, or "Service not found". */
function weekAndService(id: number, serviceId: number) {
  const found = weekWithSchedule(id)
  const service = db
    .select()
    .from(schema.musicScheduleServices)
    .where(eq(schema.musicScheduleServices.id, serviceId))
    .get()
  if (!found || !service || service.musicScheduleId !== id) throw notFound('Service not found')
  return {found, service}
}

function requireWeek(id: number) {
  const found = weekWithSchedule(id)
  if (!found) throw notFound('Week not found')
  return found
}

/* ------------------------------------------------------------ hymn picker */

// A thin list for the song picker. Lives here rather than on the hymns router
// so the Music Schedule owns the shape it needs.
export function searchMusicHymns(query: Query) {
  const q = String(query.q ?? '').trim()
  const base = db
    .select({id: schema.hymns.id, book: schema.hymns.book, number: schema.hymns.number, title: schema.hymns.title})
    .from(schema.hymns)
  return q
    ? base
        .where(
          or(
            like(sql`lower(${schema.hymns.title})`, `%${q.toLowerCase()}%`),
            eq(schema.hymns.number, Number.isFinite(Number(q)) ? Number(q) : -1),
          ),
        )
        .orderBy(asc(schema.hymns.book), asc(schema.hymns.number))
        .limit(50)
        .all()
    : base.orderBy(asc(schema.hymns.book), asc(schema.hymns.number)).limit(50).all()
}

/** The next Episode Number available in a year (ADR 0024). */
export function nextEpisode(query: Query) {
  const year = Number(query.year) || new Date().getFullYear()
  return {year, next: (highestEpisodeByYear()[year] ?? 0) + 1}
}

/* -------------------------------------------------------------- week list */

export function listMusicWeeks(query: Query) {
  const year = Number(query.year)
  const rows = db
    .select({week: schema.musicSchedules, schedule: schema.schedules})
    .from(schema.musicSchedules)
    .innerJoin(schema.schedules, eq(schema.schedules.id, schema.musicSchedules.scheduleId))
    // Newest week first — the one being planned is the one you want at the top.
    .orderBy(desc(schema.musicSchedules.weekStart))
    .all()
    .filter((r) => !Number.isFinite(year) || yearOf(r.week.weekStart) === year)

  return rows.map(({week, schedule}) => {
    const services = servicesFor(week.id)
    const episodes = services
      .map((s) => s.episodeNumber)
      .filter((n): n is number => n != null)
      .sort((a, b) => a - b)
    // The same function the week view uses, so the list can never disagree
    // with what you find when you open the week.
    const warningCount = weekWarnings(
      services.map((s) => ({...s, lines: linesFor(s.id), boothLines: boothLinesFor(s.id)})),
    ).length
    return {
      id: week.id,
      weekStart: week.weekStart,
      label: weekLabel(week.weekStart),
      status: schedule.status,
      scopeLabel: schedule.scopeLabel,
      note: week.note,
      warningCount,
      serviceCount: services.filter((s) => s.meeting).length,
      occasions: services.filter((s) => s.meeting && s.occasion).map((s) => s.occasion),
      episodeFirst: episodes[0] ?? null,
      episodeLast: episodes[episodes.length - 1] ?? null,
      updatedAt: week.updatedAt,
    }
  })
}

/** The distinct years that have weeks, for the list page's filter. */
export function listMusicWeekYears(): number[] {
  const years = new Set(
    db
      .select({weekStart: schema.musicSchedules.weekStart})
      .from(schema.musicSchedules)
      .all()
      .map((r) => yearOf(r.weekStart)),
  )
  return [...years].sort((a, b) => b - a)
}

/**
 * Earlier services to copy an order from, Standalone first and newest first —
 * last year's Thanksgiving Eve is what you are looking for, not 50 Wednesdays.
 */
export function listCopySources(query: Query) {
  const exclude = Number(query.exclude)
  const rows = db
    .select({service: schema.musicScheduleServices, weekStart: schema.musicSchedules.weekStart})
    .from(schema.musicScheduleServices)
    .innerJoin(schema.musicSchedules, eq(schema.musicSchedules.id, schema.musicScheduleServices.musicScheduleId))
    .where(Number.isFinite(exclude) ? ne(schema.musicScheduleServices.id, exclude) : undefined)
    .orderBy(desc(schema.musicScheduleServices.standalone), desc(schema.musicScheduleServices.date))
    .limit(300)
    .all()
  return rows.map(({service: s, weekStart}) => ({
    id: s.id,
    weekId: s.musicScheduleId,
    weekStart,
    date: s.date,
    name: s.name,
    serviceTimeId: s.serviceTimeId,
    occasion: s.occasion,
    musicHeading: s.musicHeading,
    standalone: s.standalone,
    title: s.title,
    lineCount: db
      .select({n: sql<number>`count(*)`})
      .from(schema.musicScheduleLines)
      .where(eq(schema.musicScheduleLines.serviceId, s.id))
      .get()!.n,
  }))
}

/* ------------------------------------------------------------ create week */

/** POST / (201). */
export function createMusicWeek(body: Body) {
  const raw = String((body as {weekStart?: string}).weekStart ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw badRequest('weekStart (YYYY-MM-DD) is required')
  const weekStart = weekStartFor(raw)
  try {
    const {weekId, status} = createWeek(weekStart)
    return {id: weekId, weekStart, status}
  } catch (err) {
    if (err instanceof WeekExistsError) throw new HttpError(409, err.message, {weekId: err.weekId})
    throw err
  }
}

/* -------------------------------------------------------------- copy week */

/**
 * Duplicate a week onto another Sunday, verbatim (POST /:id/copy, 201). Where POST / builds the next
 * week from the last one and deliberately clears what is specific to it (songs,
 * highlights, titles), a copy keeps everything and only moves the dates — it is
 * for "this week runs like that one", not for starting the next week.
 *
 * Episode Numbers are the exception: they are published identifiers and are
 * reassigned for the new dates rather than duplicated (ADR 0024).
 */
export function copyMusicWeek(sourceId: number, body: Body) {
  const source = requireWeek(sourceId)
  const raw = String((body as {weekStart?: string}).weekStart ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw badRequest('weekStart (YYYY-MM-DD) is required')
  const weekStart = weekStartFor(raw)
  if (weekStart === source.week.weekStart) throw new HttpError(409, 'That is the week being copied')
  const clash = db.select().from(schema.musicSchedules).where(eq(schema.musicSchedules.weekStart, weekStart)).get()
  if (clash) throw new HttpError(409, 'A week already exists for that Sunday', {weekId: clash.id})

  const {scopeStart, scopeEnd} = weekBounds(weekStart)
  const schedule = db
    .insert(schema.schedules)
    .values({
      scheduleType: 'music_schedule',
      scopeKind: 'date_range',
      scopeStart,
      scopeEnd,
      scopeLabel: weekLabel(weekStart),
    })
    .returning()
    .get()

  const week = db
    .insert(schema.musicSchedules)
    .values({scheduleId: schedule.id, weekStart, note: source.week.note})
    .returning()
    .get()

  const created: {id: number; date: string; meeting: boolean; uploaded: boolean}[] = []

  servicesFor(sourceId).forEach((src, i) => {
    // The service keeps its weekday; only the week moves.
    const date = serviceDateFor(weekStart, dayOfWeek(src.date))
    const service = db
      .insert(schema.musicScheduleServices)
      .values({
        musicScheduleId: week.id,
        serviceTimeId: src.serviceTimeId,
        name: src.name,
        musicHeading: src.musicHeading,
        boothHeading: src.boothHeading,
        date,
        time: src.time,
        meeting: src.meeting,
        uploaded: src.uploaded,
        standalone: src.standalone,
        occasion: src.occasion,
        title: src.title,
        titleNote: src.titleNote,
        titleHighlight: src.titleHighlight,
        scripture: src.scripture,
        scriptureNote: src.scriptureNote,
        scriptureHighlight: src.scriptureHighlight,
        sortOrder: i,
      })
      .returning()
      .get()
    created.push({id: service.id, date, meeting: service.meeting, uploaded: service.uploaded})

    insertLines(
      service.id,
      linesFor(src.id).map((l) => ({
        kind: l.kind,
        role: l.role,
        text: l.text,
        suffix: l.suffix,
        leftText: l.leftText,
        merged: l.merged,
        align: l.align,
        bold: l.bold,
        italic: l.italic,
        highlight: l.highlight,
        boothHighlight: l.boothHighlight,
        booth: l.booth,
        boothLabel: l.boothLabel,
        boothNote: l.boothNote,
        musicSheet: l.musicSheet,
        noteColumn: l.noteColumn,
        boothOneLine: l.boothOneLine,
        sticky: l.sticky,
        hymnId: l.hymnId,
        freeSongTitle: l.freeSongTitle,
      })),
    )

    boothLinesFor(src.id).forEach((bl, idx) =>
      db
        .insert(schema.musicScheduleBoothLines)
        .values({
          serviceId: service.id,
          slot: bl.slot,
          text: bl.text,
          highlight: bl.highlight,
          draftedFrom: bl.draftedFrom,
          sortOrder: idx,
        })
        .run(),
    )
  })

  const numbers = assignEpisodeNumbers(created, highestEpisodeByYear(week.id))
  for (const [id, n] of Object.entries(numbers)) {
    db.update(schema.musicScheduleServices)
      .set({episodeNumber: n})
      .where(eq(schema.musicScheduleServices.id, Number(id)))
      .run()
  }

  return {id: week.id, weekStart, status: schedule.status}
}

/* -------------------------------------------------------------- week read */

/** Everything all three pages need, in one request. */
export function getMusicWeek(id: number) {
  const {week, schedule} = requireWeek(id)
  const headings = readHeadings()

  const services = servicesFor(id).map((s) => {
    const lines = linesFor(s.id)
    const booth = boothLinesFor(s.id)
    const time = db
      .select()
      .from(schema.serviceTimes)
      .where(eq(schema.serviceTimes.id, s.serviceTimeId ?? -1))
      .get()
    const configured = s.serviceTimeId != null ? headings[String(s.serviceTimeId)] : undefined
    const nameDefault = time?.name ?? ''
    return {
      ...s,
      time: s.time ?? time?.time ?? null,
      dayOfWeek: dayOfWeek(s.date),
      name: s.name || nameDefault,
      musicHeading: s.musicHeading || configured?.music || s.name || nameDefault,
      boothHeading: s.boothHeading || configured?.booth || s.name || nameDefault,
      // What is actually stored on the row, and what it would fall back to.
      // The editor needs both so it can show an override as an override.
      nameOverride: s.name,
      timeOverride: s.time,
      musicHeadingOverride: s.musicHeading,
      boothHeadingOverride: s.boothHeading,
      nameDefault,
      timeDefault: time?.time ?? null,
      musicHeadingDefault: configured?.music || nameDefault,
      boothHeadingDefault: configured?.booth || nameDefault,
      lines,
      boothLines: booth.map((bl) => ({...bl, stale: boothLineStale(bl, lines)})),
    }
  })

  // A Standalone service marked after the next week was built: that week copied
  // from it and is left alone, so the editor points it out instead.
  const laterWeekExists = !!db
    .select({id: schema.musicSchedules.id})
    .from(schema.musicSchedules)
    .where(gt(schema.musicSchedules.weekStart, week.weekStart))
    .get()

  const scanPhotos = db
    .select({photos: schema.musicScheduleScans.photos})
    .from(schema.musicScheduleScans)
    .where(and(eq(schema.musicScheduleScans.musicScheduleId, id), eq(schema.musicScheduleScans.status, 'applied')))
    .all()
    .flatMap((r) => JSON.parse(r.photos) as string[])

  return {
    id: week.id,
    weekStart: week.weekStart,
    label: weekLabel(week.weekStart),
    note: week.note,
    status: schedule.status,
    scopeLabel: schedule.scopeLabel,
    updatedAt: week.updatedAt,
    laterWeekExists,
    scanPhotos,
    services,
    footer: {
      blocks: readJson<FooterBlock[]>('schedules.musicSchedule.footerBlocks', []),
      imagePath: readSetting('schedules.musicSchedule.footerImagePath'),
      placement: (readSetting('schedules.musicSchedule.footerPlacement') ?? 'last') as 'last' | 'every' | 'never',
    },
  }
}

export function updateMusicWeek(id: number, body: Body) {
  const found = requireWeek(id)
  const b = body as {status?: string; note?: string}
  if (b.status !== undefined && b.status !== 'draft' && b.status !== 'final') {
    throw badRequest("status must be 'draft' or 'final'")
  }
  if (b.status !== undefined) {
    db.update(schema.schedules)
      .set({status: b.status, updatedAt: new Date().toISOString()})
      .where(eq(schema.schedules.id, found.schedule.id))
      .run()
  }
  if (b.note !== undefined) {
    db.update(schema.musicSchedules)
      .set({note: String(b.note), updatedAt: new Date().toISOString()})
      .where(eq(schema.musicSchedules.id, id))
      .run()
  }
  return {id, status: b.status ?? found.schedule.status, note: b.note ?? found.week.note}
}

/** DELETE /:id (204). */
export function deleteMusicWeek(id: number): void {
  const found = requireWeek(id)
  // Cascades to the week, its services, lines and booth lines.
  db.delete(schema.schedules).where(eq(schema.schedules.id, found.schedule.id)).run()
}

/* ----------------------------------------------------------- one service */

/** Add a one-off service (a revival night) with no Service Time behind it (201). */
export function addMusicService(id: number, body: Body) {
  const found = requireWeek(id)
  const b = body as {name?: string; date?: string; time?: string}
  const date = String(b.date ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest('date (YYYY-MM-DD) is required')
  const existing = servicesFor(id)
  const service = db
    .insert(schema.musicScheduleServices)
    .values({
      musicScheduleId: id,
      serviceTimeId: null,
      name: String(b.name ?? 'Service'),
      date,
      time: b.time ? String(b.time) : null,
      sortOrder: existing.length,
    })
    .returning()
    .get()
  touch(id, found.schedule.id)
  return service
}

export function updateMusicService(id: number, serviceId: number, body: Body) {
  const {found, service} = weekAndService(id, serviceId)
  const b = body
  const patch: Record<string, unknown> = {}
  const strings = [
    'name',
    'musicHeading',
    'boothHeading',
    'title',
    'titleNote',
    'scripture',
    'scriptureNote',
    'occasion',
  ] as const
  for (const k of strings) if (b[k] !== undefined) patch[k] = String(b[k] ?? '')
  for (const k of ['meeting', 'uploaded', 'titleHighlight', 'scriptureHighlight', 'standalone'] as const)
    if (b[k] !== undefined) patch[k] = Boolean(b[k])
  if (b.time !== undefined) patch.time = b.time ? String(b.time) : null
  if (b.serviceTimeId !== undefined) {
    const n = Number(b.serviceTimeId)
    patch.serviceTimeId = Number.isInteger(n) && n > 0 ? n : null
  }
  if (b.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(b.date))) patch.date = String(b.date)
  if (b.episodeNumber !== undefined) {
    const n = Number(b.episodeNumber)
    patch.episodeNumber = Number.isInteger(n) && n > 0 ? n : null
  }
  if (Object.keys(patch).length) {
    db.update(schema.musicScheduleServices).set(patch).where(eq(schema.musicScheduleServices.id, serviceId)).run()
  }
  touch(id, found.schedule.id)
  return {...service, ...patch} as typeof service
}

/** DELETE /:id/services/:serviceId (204). */
export function deleteMusicService(id: number, serviceId: number): void {
  const found = requireWeek(id)
  db.delete(schema.musicScheduleServices)
    .where(and(eq(schema.musicScheduleServices.id, serviceId), eq(schema.musicScheduleServices.musicScheduleId, id)))
    .run()
  touch(id, found.schedule.id)
}

/** Replace a Service Order wholesale — the list is small and strictly ordered. */
export function saveMusicLines(id: number, serviceId: number, body: Body) {
  const {found} = weekAndService(id, serviceId)
  const lines = (body as {lines?: LineInput[]}).lines
  if (!Array.isArray(lines)) throw badRequest('lines[] is required')
  replaceLines(serviceId, lines)
  touch(id, found.schedule.id)
  return {lines: linesFor(serviceId)}
}

/** Replace this service's order with an earlier service's (decision: Copy order from…). */
export function copyServiceOrder(id: number, serviceId: number, body: Body): {ok: true} {
  const found = weekWithSchedule(id)
  const service = serviceInWeek(id, serviceId)
  if (!found || !service) throw notFound('Service not found')
  const fromServiceId = Number((body as {fromServiceId?: number}).fromServiceId)
  if (!Number.isInteger(fromServiceId) || fromServiceId === serviceId) {
    throw badRequest('fromServiceId must be another service')
  }
  try {
    copyOrder(serviceId, fromServiceId)
  } catch {
    throw notFound('Source service not found')
  }
  touch(id, found.schedule.id)
  return {ok: true}
}

/**
 * Replace the condensed Sound Booth lines. `draftedFrom` is stamped with the
 * draft that was current at save time, which is how staleness is detected
 * later — see docs/adr/0022-sound-booth-sheet-projection.md.
 */
export function saveBoothLines(id: number, serviceId: number, body: Body) {
  const {found} = weekAndService(id, serviceId)
  const incoming = (body as {boothLines?: {slot?: string; text?: string; highlight?: boolean}[]}).boothLines
  if (!Array.isArray(incoming)) throw badRequest('boothLines[] is required')
  const lines = linesFor(serviceId)
  db.transaction(() => {
    db.delete(schema.musicScheduleBoothLines).where(eq(schema.musicScheduleBoothLines.serviceId, serviceId)).run()
    incoming
      .filter((bl) => BOOTH_SLOTS.has(String(bl.slot)))
      .forEach((bl, i) => {
        const slot = bl.slot as MusicBoothSlot
        db.insert(schema.musicScheduleBoothLines)
          .values({
            serviceId,
            slot,
            text: String(bl.text ?? ''),
            highlight: Boolean(bl.highlight),
            draftedFrom: draftBoothLine(slot, lines)?.text ?? '',
            sortOrder: i,
          })
          .run()
      })
  })
  touch(id, found.schedule.id)
  return {boothLines: boothLinesFor(serviceId).map((bl) => ({...bl, stale: boothLineStale(bl, lines)}))}
}

/**
 * Discard the stored edit and take a fresh draft. Never automatic (ADR 0022). With no draft the line
 * is removed, and the answer's booth lines carry no `stale` flag, as the route sent them.
 */
export function rewriteBoothLine(id: number, serviceId: number, slotParam: string) {
  const slot = String(slotParam)
  const found = weekWithSchedule(id)
  if (!found || !BOOTH_SLOTS.has(slot)) throw notFound('Not found')
  const lines = linesFor(serviceId)
  const draft = draftBoothLine(slot as MusicBoothSlot, lines)
  if (!draft) {
    db.delete(schema.musicScheduleBoothLines)
      .where(
        and(
          eq(schema.musicScheduleBoothLines.serviceId, serviceId),
          eq(schema.musicScheduleBoothLines.slot, slot as MusicBoothSlot),
        ),
      )
      .run()
    touch(id, found.schedule.id)
    return {boothLines: boothLinesFor(serviceId)}
  }
  const existing = db
    .select()
    .from(schema.musicScheduleBoothLines)
    .where(
      and(
        eq(schema.musicScheduleBoothLines.serviceId, serviceId),
        eq(schema.musicScheduleBoothLines.slot, slot as MusicBoothSlot),
      ),
    )
    .get()
  if (existing) {
    db.update(schema.musicScheduleBoothLines)
      .set({text: draft.text, highlight: draft.highlight, draftedFrom: draft.text})
      .where(eq(schema.musicScheduleBoothLines.id, existing.id))
      .run()
  } else {
    db.insert(schema.musicScheduleBoothLines)
      .values({
        serviceId,
        slot: slot as MusicBoothSlot,
        text: draft.text,
        highlight: draft.highlight,
        draftedFrom: draft.text,
      })
      .run()
  }
  touch(id, found.schedule.id)
  return {boothLines: boothLinesFor(serviceId).map((bl) => ({...bl, stale: boothLineStale(bl, lines)}))}
}

/**
 * Store this service's line structure as the default for its Service Time —
 * what a first week with no predecessor is built from. Songs and highlights are
 * stripped: a default is a skeleton, not last week's content.
 */
export function saveServiceAsDefault(id: number, serviceId: number) {
  const {service} = weekAndService(id, serviceId)
  if (service.serviceTimeId == null) throw badRequest('A one-off service has no Service Time to be the default for')
  if (service.standalone) throw badRequest('A Standalone order is never saved as the default')
  const orders = readDefaultOrders()
  orders[String(service.serviceTimeId)] = linesFor(serviceId).map((l) => ({
    kind: l.kind,
    role: l.role,
    text: l.text,
    suffix: l.suffix,
    leftText: l.leftText,
    merged: l.merged,
    align: l.align,
    bold: l.bold,
    italic: l.italic,
    booth: l.booth,
    boothLabel: l.boothLabel,
    boothNote: l.boothNote,
    musicSheet: l.musicSheet,
    noteColumn: l.noteColumn,
    boothOneLine: l.boothOneLine,
    sticky: l.sticky,
  }))
  db.insert(schema.settings)
    .values({
      key: 'schedules.musicSchedule.defaultOrders',
      value: JSON.stringify(orders),
      updatedAt: new Date().toISOString(),
    })
    .onConflictDoUpdate({
      target: schema.settings.key,
      set: {value: JSON.stringify(orders), updatedAt: new Date().toISOString()},
    })
    .run()
  return {serviceTimeId: service.serviceTimeId, lines: orders[String(service.serviceTimeId)].length}
}
