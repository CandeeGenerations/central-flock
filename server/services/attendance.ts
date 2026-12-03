import {and, asc, desc, eq, gte, lte, sql} from 'drizzle-orm'
import type {SQLiteColumn, SQLiteTable} from 'drizzle-orm/sqlite-core'
import {randomBytes} from 'node:crypto'

import {db, schema} from '../db/index.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'

// Attendance admin: Service Times, Service Records, Recorders, the chart series and the summary tiles.
// /api/attendance (server/routes/attendance.ts) and the Attendance server functions
// (src/lib/server-fns/attendance.functions.ts) both call these. The public recorder link (the token
// gate, tallies, week views) is server/webhooks/attendance.ts; it only reads the recorders and service
// times kept here.

/** A query string as Express parsed it (`req.query`); only string values are read. */
export type Query = Record<string, unknown>
/** A JSON body as express.json() handed it to the route (`req.body`). */
export type Body = Record<string, unknown>

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const newToken = () => randomBytes(24).toString('base64url')
type Metric = 'attendance' | 'streaming' | 'total'

const dateParam = (raw: unknown): string | null => (typeof raw === 'string' && DATE_RE.test(raw) ? raw : null)

/** The `:id` path parameter of a write: anything but an integer is a 400, as the routes answered. */
function requireIntId(id: number) {
  if (!Number.isInteger(id)) throw badRequest('bad id')
}

function metricExpr(metric: Metric) {
  const a = schema.serviceRecords.attendance
  const s = schema.serviceRecords.streaming
  if (metric === 'attendance') return sql<number>`${a}`
  if (metric === 'streaming') return sql<number>`${s}`
  return sql<number>`coalesce(${a}, 0) + coalesce(${s}, 0)`
}

// Records must have the metric present (blank != 0). For total, either field present.
function metricPresent(metric: Metric) {
  const a = schema.serviceRecords.attendance
  const s = schema.serviceRecords.streaming
  if (metric === 'attendance') return sql`${a} is not null`
  if (metric === 'streaming') return sql`${s} is not null`
  return sql`(${a} is not null or ${s} is not null)`
}

// --- Service Times ----------------------------------------------------------

/** GET /service-times[?includeInactive=1] */
export function listServiceTimes(query: Query) {
  const includeInactive = query.includeInactive === '1' || query.includeInactive === 'true'
  const rows = db
    .select({
      id: schema.serviceTimes.id,
      name: schema.serviceTimes.name,
      dayOfWeek: schema.serviceTimes.dayOfWeek,
      time: schema.serviceTimes.time,
      active: schema.serviceTimes.active,
      sortOrder: schema.serviceTimes.sortOrder,
      // Written out rather than interpolated: drizzle's sql template renders a
      // column as a bare `"id"`, which inside the subquery binds to
      // service_records.id and counted nothing.
      recordCount: sql<number>`(
        select count(*) from service_records r where r.service_time_id = service_times.id
      )`,
    })
    .from(schema.serviceTimes)
    .all()
  const filtered = includeInactive ? rows : rows.filter((r) => r.active)
  filtered.sort((a, b) => a.sortOrder - b.sortOrder || a.time.localeCompare(b.time))
  return filtered
}

/** POST /service-times (201) */
export function createServiceTime(body: Body) {
  const {name, dayOfWeek, time} = body as {name?: string; dayOfWeek?: number; time?: string}
  if (
    !name?.trim() ||
    !Number.isInteger(dayOfWeek) ||
    dayOfWeek! < 0 ||
    dayOfWeek! > 6 ||
    !/^\d{2}:\d{2}$/.test(time ?? '')
  ) {
    throw badRequest('name, dayOfWeek (0–6), time (HH:MM) required')
  }
  const maxSort =
    db
      .select({m: sql<number>`coalesce(max(${schema.serviceTimes.sortOrder}), 0)`})
      .from(schema.serviceTimes)
      .get()?.m ?? 0
  return db
    .insert(schema.serviceTimes)
    .values({name: name.trim(), dayOfWeek: dayOfWeek!, time: time!, sortOrder: maxSort + 1})
    .returning()
    .get()
}

/** PATCH /service-times/:id */
export function updateServiceTime(id: number, body: Body) {
  requireIntId(id)
  const b = body as {name?: string; dayOfWeek?: number; time?: string; active?: boolean; sortOrder?: number}
  const set: Record<string, unknown> = {updatedAt: sql`datetime('now')`}
  if (b.name !== undefined) set.name = String(b.name).trim()
  if (b.dayOfWeek !== undefined) set.dayOfWeek = b.dayOfWeek
  if (b.time !== undefined) set.time = b.time
  if (b.active !== undefined) set.active = b.active
  if (b.sortOrder !== undefined) set.sortOrder = b.sortOrder
  const row = db.update(schema.serviceTimes).set(set).where(eq(schema.serviceTimes.id, id)).returning().get()
  if (!row) throw notFound('not found')
  return row
}

/** POST /service-times/reorder */
export function reorderServiceTimes(body: Body) {
  const {ids} = body as {ids?: number[]}
  if (!Array.isArray(ids)) throw badRequest('ids array required')
  db.transaction((tx) => {
    ids.forEach((id, i) => {
      tx.update(schema.serviceTimes)
        .set({sortOrder: i + 1})
        .where(eq(schema.serviceTimes.id, id))
        .run()
    })
  })
  return {ok: true as const}
}

/**
 * DELETE /service-times/:id. Hard-delete only when nothing references the service time; otherwise a
 * 409 that says to soft-retire it via active=false.
 */
export function deleteServiceTime(id: number) {
  requireIntId(id)
  // Nursery and special music reference service_times too since docs/adr/0025.
  // Counting only service_records here would let a Service Time with no
  // attendance but hundreds of nursery assignments delete and cascade them.
  const countOf = (col: SQLiteColumn) =>
    db
      .select({n: sql<number>`count(*)`})
      .from(col.table as SQLiteTable)
      .where(eq(col, id))
      .get()!.n

  const recordCount = countOf(schema.serviceRecords.serviceTimeId)
  const references = [
    {label: 'attendance records', n: recordCount},
    {label: 'sermons', n: countOf(schema.sermons.serviceTimeId)},
    {label: 'nursery assignments', n: countOf(schema.nurseryAssignments.serviceTimeId)},
    {
      label: 'nursery worker eligibility rows',
      n: countOf(schema.nurseryWorkerServices.serviceTimeId),
    },
    {
      label: 'nursery service config',
      n: countOf(schema.nurseryServiceConfig.serviceTimeId),
    },
    {label: 'special music', n: countOf(schema.specialMusic.serviceTimeId)},
    {
      label: 'music schedule services',
      n: countOf(schema.musicScheduleServices.serviceTimeId),
    },
  ].filter((r) => r.n > 0)

  if (references.length > 0) {
    const detail = references.map((r) => `${r.n} ${r.label}`).join(', ')
    throw new HttpError(409, `has ${detail} — retire it instead`, {recordCount, references})
  }
  db.delete(schema.serviceTimes).where(eq(schema.serviceTimes.id, id)).run()
  return {ok: true as const}
}

// --- Records ----------------------------------------------------------------

/** GET /records?serviceTimeId=&from=&to=&limit= */
export function listRecords(query: Query) {
  const serviceTimeId = query.serviceTimeId ? Number(query.serviceTimeId) : null
  const from = dateParam(query.from)
  const to = dateParam(query.to)
  const limit = Math.min(Number(query.limit) || 100, 1000)
  const conds = []
  if (serviceTimeId) conds.push(eq(schema.serviceRecords.serviceTimeId, serviceTimeId))
  if (from) conds.push(gte(schema.serviceRecords.serviceDate, from))
  if (to) conds.push(lte(schema.serviceRecords.serviceDate, to))
  return (
    db
      .select({
        id: schema.serviceRecords.id,
        serviceTimeId: schema.serviceRecords.serviceTimeId,
        serviceTimeName: schema.serviceTimes.name,
        serviceDate: schema.serviceRecords.serviceDate,
        attendance: schema.serviceRecords.attendance,
        streaming: schema.serviceRecords.streaming,
        enteredBy: schema.serviceRecords.latestRecorderName,
        enteredAt: schema.serviceRecords.latestEnteredAt,
      })
      .from(schema.serviceRecords)
      .innerJoin(schema.serviceTimes, eq(schema.serviceTimes.id, schema.serviceRecords.serviceTimeId))
      .where(conds.length ? and(...conds) : undefined)
      // Newest day first, and within a day the latest service first — Sunday
      // Evening, Sunday Morning, Sunday School — which is the order the week is
      // entered in and so the order it reads back in.
      .orderBy(desc(schema.serviceRecords.serviceDate), desc(schema.serviceTimes.sortOrder))
      .limit(limit)
      .all()
  )
}

/**
 * PATCH /records/:id: an admin correction. Overwrites the values, attributes the latest entry to
 * "Admin" and appends to the change log.
 */
export function correctRecord(id: number, body: Body) {
  requireIntId(id)
  const b = body as {attendance?: number | null; streaming?: number | null}
  const clean = (v: number | null | undefined) => {
    if (v === undefined) return undefined
    if (v === null) return null
    if (!Number.isInteger(v) || v < 0 || v > 100000) return NaN
    return v
  }
  const att = clean(b.attendance)
  const strm = clean(b.streaming)
  if (Number.isNaN(att) || Number.isNaN(strm)) {
    throw badRequest('attendance/streaming must be integers 0–100000 or null')
  }
  const existing = db
    .select({attendance: schema.serviceRecords.attendance, streaming: schema.serviceRecords.streaming})
    .from(schema.serviceRecords)
    .where(eq(schema.serviceRecords.id, id))
    .get()
  if (!existing) throw notFound('not found')
  const finalAtt = att === undefined ? existing.attendance : att
  const finalStrm = strm === undefined ? existing.streaming : strm

  db.transaction((tx) => {
    tx.update(schema.serviceRecords)
      .set({
        attendance: finalAtt,
        streaming: finalStrm,
        latestRecorderId: null,
        latestRecorderName: 'Admin',
        latestEnteredAt: sql`datetime('now')`,
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(schema.serviceRecords.id, id))
      .run()
    tx.insert(schema.serviceRecordEdits)
      .values({
        serviceRecordId: id,
        recorderId: null,
        recorderName: 'Admin',
        attendance: finalAtt,
        streaming: finalStrm,
      })
      .run()
  })
  return {id, attendance: finalAtt, streaming: finalStrm, enteredBy: 'Admin'}
}

/** GET /records/:id/history: the full change log for a record, newest first. */
export function recordHistory(id: number) {
  requireIntId(id)
  return db
    .select({
      id: schema.serviceRecordEdits.id,
      recorderName: schema.serviceRecordEdits.recorderName,
      kind: schema.serviceRecordEdits.kind,
      adjustment: schema.serviceRecordEdits.adjustment,
      attendance: schema.serviceRecordEdits.attendance,
      streaming: schema.serviceRecordEdits.streaming,
      createdAt: schema.serviceRecordEdits.createdAt,
    })
    .from(schema.serviceRecordEdits)
    .where(eq(schema.serviceRecordEdits.serviceRecordId, id))
    .orderBy(desc(schema.serviceRecordEdits.id))
    .all()
}

// --- Recorders --------------------------------------------------------------

/** GET /config: the public entry link base for building recorder copy-links (e.g. https://attendance.cgen.cc). */
export function attendanceConfig() {
  return {publicUrlBase: process.env.ATTENDANCE_PUBLIC_URL_BASE || ''}
}

/** GET /recorders */
export function listRecorders() {
  return db
    .select({
      id: schema.recorders.id,
      name: schema.recorders.name,
      token: schema.recorders.token,
      active: schema.recorders.active,
      editCount: sql<number>`(
        select count(*) from service_record_edits e where e.recorder_id = recorders.id
      )`,
    })
    .from(schema.recorders)
    .orderBy(asc(schema.recorders.name))
    .all()
}

/** POST /recorders (201): a new recorder with a fresh link token. */
export function createRecorder(body: Body) {
  const name = String((body as {name?: string}).name ?? '').trim()
  if (!name) throw badRequest('name required')
  return db.insert(schema.recorders).values({name, token: newToken()}).returning().get()
}

/** PATCH /recorders/:id */
export function updateRecorder(id: number, body: Body) {
  requireIntId(id)
  const b = body as {name?: string; active?: boolean}
  const set: Record<string, unknown> = {updatedAt: sql`datetime('now')`}
  if (b.name !== undefined) set.name = String(b.name).trim()
  if (b.active !== undefined) set.active = b.active
  const row = db.update(schema.recorders).set(set).where(eq(schema.recorders.id, id)).returning().get()
  if (!row) throw notFound('not found')
  return row
}

/** POST /recorders/:id/regenerate: a new token, which invalidates the old link and keeps history. */
export function regenerateRecorderToken(id: number) {
  requireIntId(id)
  const row = db
    .update(schema.recorders)
    .set({token: newToken(), updatedAt: sql`datetime('now')`})
    .where(eq(schema.recorders.id, id))
    .returning()
    .get()
  if (!row) throw notFound('not found')
  return row
}

/** DELETE /recorders/:id: hard-delete only when the recorder has no edits; otherwise retire it. */
export function deleteRecorder(id: number) {
  requireIntId(id)
  const count = db
    .select({n: sql<number>`count(*)`})
    .from(schema.serviceRecordEdits)
    .where(eq(schema.serviceRecordEdits.recorderId, id))
    .get()!.n
  if (count > 0) throw new HttpError(409, `has ${count} edits — retire it instead`, {editCount: count})
  // The schema declares service_records.latest_recorder_id ON DELETE SET NULL, but migration 0034 added
  // the column without it, so a database built from the migrations (production included) refuses the
  // delete while a record still names this recorder as its latest. Clear it here, as the schema says
  // the database should. The migration that fixes the constraint waits until the TanStack rewrite has
  // merged, since the rewrite changes no schema (plans/tanstack-migration.md, decision 22).
  db.transaction((tx) => {
    tx.update(schema.serviceRecords)
      .set({latestRecorderId: null})
      .where(eq(schema.serviceRecords.latestRecorderId, id))
      .run()
    tx.delete(schema.recorders).where(eq(schema.recorders.id, id)).run()
  })
  return {ok: true as const}
}

// --- Chart series -----------------------------------------------------------

/**
 * GET /series?metric=&serviceTimeId=all|<id>&from=&to=: `[{date, value}]` ascending.
 * serviceTimeId=all sums the metric per date.
 */
export function attendanceSeries(query: Query) {
  const metric = (
    ['attendance', 'streaming', 'total'].includes(String(query.metric)) ? query.metric : 'attendance'
  ) as Metric
  const stParam = String(query.serviceTimeId ?? 'all')
  const from = dateParam(query.from)
  const to = dateParam(query.to)

  const conds = [metricPresent(metric)]
  if (stParam !== 'all') {
    const id = Number(stParam)
    if (Number.isInteger(id)) conds.push(eq(schema.serviceRecords.serviceTimeId, id))
  }
  if (from) conds.push(gte(schema.serviceRecords.serviceDate, from))
  if (to) conds.push(lte(schema.serviceRecords.serviceDate, to))

  const points = db
    .select({
      date: schema.serviceRecords.serviceDate,
      value: sql<number>`sum(${metricExpr(metric)})`,
    })
    .from(schema.serviceRecords)
    .where(and(...conds))
    .groupBy(schema.serviceRecords.serviceDate)
    .orderBy(asc(schema.serviceRecords.serviceDate))
    .all()
  return {metric, serviceTimeId: stParam, points}
}

// --- Summary tiles ----------------------------------------------------------

/** GET /summary?serviceTimeId=: this-month and this-year totals and averages, per metric (UTC dates). */
export function attendanceSummary(query: Query, now = new Date()) {
  const stParam = String(query.serviceTimeId ?? 'all')
  const stId = stParam !== 'all' && Number.isInteger(Number(stParam)) ? Number(stParam) : null

  const y = now.getUTCFullYear()
  const monthStart = `${y}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`
  const yearStart = `${y}-01-01`

  function agg(metric: Metric, from: string) {
    const conds = [metricPresent(metric), gte(schema.serviceRecords.serviceDate, from)]
    if (stId) conds.push(eq(schema.serviceRecords.serviceTimeId, stId))
    const r = db
      .select({
        total: sql<number>`coalesce(sum(${metricExpr(metric)}), 0)`,
        count: sql<number>`count(*)`,
      })
      .from(schema.serviceRecords)
      .where(and(...conds))
      .get()!
    return {total: r.total, count: r.count, avg: r.count ? Math.round(r.total / r.count) : 0}
  }

  const metrics: Metric[] = ['attendance', 'streaming', 'total']
  const out: Record<string, {month: ReturnType<typeof agg>; year: ReturnType<typeof agg>}> = {}
  for (const m of metrics) out[m] = {month: agg(m, monthStart), year: agg(m, yearStart)}
  return {monthStart, yearStart, metrics: out}
}
