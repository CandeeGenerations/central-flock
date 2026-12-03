import {and, asc, eq, gte, lte, sql} from 'drizzle-orm'

import {type Quarter, isQuarter, sundaysInQuarter} from '../../src/lib/sunday-school-roll-core.js'
import {db, schema} from '../db/index.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'

// Sunday School stats: Departments, the quarter grid of per-Department counts, the chart series and
// the summary tiles. /api/sunday-school-stats (server/routes/sunday-school-stats.ts) and the Sunday
// School stats server functions (src/lib/server-fns/sunday-school-stats.functions.ts) both call these.
//
// Modelled on Attendance's /series and /summary, but records a different thing entirely: this is the
// per-Department children's count, never the usher's whole-room Service Record. The two are never
// joined and never shown together. See ADR 0031.

/** A query string as Express parsed it (`req.query`); only string values are read. */
export type Query = Record<string, unknown>
/** A JSON body as express.json() handed it to the route (`req.body`). */
export type Body = Record<string, unknown>

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
type Metric = 'girls' | 'boys' | 'total'

const isMetric = (v: unknown): v is Metric => v === 'girls' || v === 'boys' || v === 'total'

function metricExpr(metric: Metric) {
  const g = schema.sundaySchoolDepartmentCounts.girls
  const b = schema.sundaySchoolDepartmentCounts.boys
  if (metric === 'girls') return sql<number>`${g}`
  if (metric === 'boys') return sql<number>`${b}`
  return sql<number>`coalesce(${g}, 0) + coalesce(${b}, 0)`
}

// Blank is not zero, so a row only counts toward a metric it actually carries.
// For total, either column being present is enough.
function metricPresent(metric: Metric) {
  const g = schema.sundaySchoolDepartmentCounts.girls
  const b = schema.sundaySchoolDepartmentCounts.boys
  if (metric === 'girls') return sql`${g} is not null`
  if (metric === 'boys') return sql`${b} is not null`
  return sql`(${g} is not null or ${b} is not null)`
}

/** `departmentId` query param -> a numeric id, or null for "all combined". */
function departmentFilter(raw: unknown): number | null {
  const s = String(raw ?? 'all')
  if (s === 'all') return null
  const id = Number(s)
  return Number.isInteger(id) ? id : null
}

/** The `:id` path parameter of a write: anything but an integer is a 400, as the routes answered. */
function requireIntId(id: number) {
  if (!Number.isInteger(id)) throw badRequest('bad id')
}

// --- Departments ------------------------------------------------------------

/** GET /departments[?includeInactive=1] */
export function listDepartments(query: Query) {
  const includeInactive = query.includeInactive === '1' || query.includeInactive === 'true'
  const rows = db
    .select({
      id: schema.sundaySchoolDepartments.id,
      name: schema.sundaySchoolDepartments.name,
      active: schema.sundaySchoolDepartments.active,
      sortOrder: schema.sundaySchoolDepartments.sortOrder,
      // Written out rather than interpolated: drizzle's sql template renders a
      // column as a bare `"id"`, which inside a subquery binds to the INNER
      // table and silently counts the wrong thing.
      countCount: sql<number>`(
        select count(*) from sunday_school_department_counts c
        where c.department_id = sunday_school_departments.id
      )`,
    })
    .from(schema.sundaySchoolDepartments)
    .all()
  const filtered = includeInactive ? rows : rows.filter((r) => r.active)
  filtered.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  return filtered
}

/** POST /departments (201) */
export function createDepartment(body: Body) {
  const {name} = body as {name?: string}
  if (typeof name !== 'string' || !name.trim()) throw badRequest('name required')
  const maxOrder =
    db
      .select({n: sql<number>`coalesce(max(${schema.sundaySchoolDepartments.sortOrder}), -1)`})
      .from(schema.sundaySchoolDepartments)
      .get()?.n ?? -1
  return db
    .insert(schema.sundaySchoolDepartments)
    .values({name: name.trim(), sortOrder: maxOrder + 1})
    .returning()
    .get()
}

/** PATCH /departments/:id */
export function updateDepartment(id: number, body: Body) {
  requireIntId(id)
  const {name, active, sortOrder} = body as {name?: string; active?: boolean; sortOrder?: number}
  const patch: Record<string, unknown> = {updatedAt: sql`(datetime('now'))`}
  if (typeof name === 'string') {
    if (!name.trim()) throw badRequest('name cannot be blank')
    patch.name = name.trim()
  }
  if (typeof active === 'boolean') patch.active = active
  if (Number.isInteger(sortOrder)) patch.sortOrder = sortOrder
  const row = db
    .update(schema.sundaySchoolDepartments)
    .set(patch)
    .where(eq(schema.sundaySchoolDepartments.id, id))
    .returning()
    .get()
  if (!row) throw notFound('not found')
  return row
}

/** POST /departments/reorder */
export function reorderDepartments(body: Body) {
  const {ids} = body as {ids?: number[]}
  if (!Array.isArray(ids)) throw badRequest('ids array required')
  db.transaction((tx) => {
    ids.forEach((id, i) => {
      tx.update(schema.sundaySchoolDepartments)
        .set({sortOrder: i})
        .where(eq(schema.sundaySchoolDepartments.id, id))
        .run()
    })
  })
  return {ok: true as const}
}

/**
 * DELETE /departments/:id. Hard-delete only when the department has zero counts; otherwise retire it
 * via PATCH active=false, which keeps its history in every past quarter.
 */
export function deleteDepartment(id: number) {
  requireIntId(id)
  const countCount = db
    .select({n: sql<number>`count(*)`})
    .from(schema.sundaySchoolDepartmentCounts)
    .where(eq(schema.sundaySchoolDepartmentCounts.departmentId, id))
    .get()!.n
  if (countCount > 0) {
    throw new HttpError(409, `has ${countCount} recorded weeks — retire it instead`, {countCount})
  }
  db.delete(schema.sundaySchoolDepartments).where(eq(schema.sundaySchoolDepartments.id, id)).run()
  return {ok: true as const}
}

// --- Years ------------------------------------------------------------------

/**
 * GET /years: which years the year picker offers, newest first. Every year that actually has counts,
 * plus this year and next so a new quarter can be started before it has data. Derived rather than a
 * rolling window off the current year, which would both offer empty years below the first record and
 * drop real ones off the bottom as time passes.
 */
export function listYears(now = new Date()) {
  const rows = db
    .select({year: sql<string>`substr(${schema.sundaySchoolDepartmentCounts.weekOf}, 1, 4)`})
    .from(schema.sundaySchoolDepartmentCounts)
    .groupBy(sql`substr(${schema.sundaySchoolDepartmentCounts.weekOf}, 1, 4)`)
    .all()
  const thisYear = now.getUTCFullYear()
  const years = new Set<number>([thisYear, thisYear + 1])
  for (const r of rows) {
    const y = Number(r.year)
    if (Number.isInteger(y)) years.add(y)
  }
  return [...years].sort((a, b) => b - a)
}

// --- Quarter grid -----------------------------------------------------------

/**
 * GET /grid?year=&quarter=: every Sunday in the quarter crossed with every department, blanks
 * included. The Sundays come from sundaysInQuarter() — the same helper the Roll uses to derive its
 * date columns — so there is exactly one copy of that arithmetic.
 */
export function quarterGrid(query: Query) {
  const year = Number(query.year)
  const quarterRaw = Number(query.quarter)
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !isQuarter(quarterRaw)) {
    throw badRequest('year and quarter (1-4) required')
  }
  const quarter = quarterRaw as Quarter
  const weeks = sundaysInQuarter(year, quarter)

  const departments = db
    .select({
      id: schema.sundaySchoolDepartments.id,
      name: schema.sundaySchoolDepartments.name,
      active: schema.sundaySchoolDepartments.active,
      sortOrder: schema.sundaySchoolDepartments.sortOrder,
    })
    .from(schema.sundaySchoolDepartments)
    .all()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))

  const counts = db
    .select({
      weekOf: schema.sundaySchoolDepartmentCounts.weekOf,
      departmentId: schema.sundaySchoolDepartmentCounts.departmentId,
      girls: schema.sundaySchoolDepartmentCounts.girls,
      boys: schema.sundaySchoolDepartmentCounts.boys,
    })
    .from(schema.sundaySchoolDepartmentCounts)
    .where(
      and(
        gte(schema.sundaySchoolDepartmentCounts.weekOf, weeks[0]),
        lte(schema.sundaySchoolDepartmentCounts.weekOf, weeks[weeks.length - 1]),
      ),
    )
    .all()

  // A retired department still renders when the quarter has data for it, so a
  // past quarter reads the way it was recorded.
  const used = new Set(counts.map((c) => c.departmentId))
  return {
    year,
    quarter,
    weeks,
    departments: departments.filter((d) => d.active || used.has(d.id)),
    counts,
  }
}

/** PUT /counts: one cell of the grid. Both blank clears it. */
export function saveCount(body: Body) {
  const {weekOf, departmentId, girls, boys} = body as {
    weekOf?: string
    departmentId?: number
    girls?: number | null
    boys?: number | null
  }
  if (typeof weekOf !== 'string' || !DATE_RE.test(weekOf)) throw badRequest('weekOf must be YYYY-MM-DD')
  if (new Date(weekOf + 'T12:00:00Z').getUTCDay() !== 0) throw badRequest('weekOf must be a Sunday')
  if (!Number.isInteger(departmentId)) throw badRequest('departmentId required')
  const clean = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null
    const n = Number(v)
    return Number.isInteger(n) && n >= 0 ? n : null
  }
  const g = clean(girls)
  const b = clean(boys)

  // Both blank means the cell was cleared — drop the row rather than storing
  // a pair of nulls, so "no row" and "no data" stay the same thing.
  if (g === null && b === null) {
    db.delete(schema.sundaySchoolDepartmentCounts)
      .where(
        and(
          eq(schema.sundaySchoolDepartmentCounts.weekOf, weekOf),
          eq(schema.sundaySchoolDepartmentCounts.departmentId, departmentId!),
        ),
      )
      .run()
    return {weekOf, departmentId: departmentId!, girls: null, boys: null}
  }

  return db
    .insert(schema.sundaySchoolDepartmentCounts)
    .values({weekOf, departmentId: departmentId!, girls: g, boys: b})
    .onConflictDoUpdate({
      target: [schema.sundaySchoolDepartmentCounts.weekOf, schema.sundaySchoolDepartmentCounts.departmentId],
      set: {girls: g, boys: b, updatedAt: sql`(datetime('now'))`},
    })
    .returning()
    .get()
}

// --- Chart series -----------------------------------------------------------

/** GET /series?metric=&departmentId=&from=&to=: one point per Sunday, already weekly. */
export function sundaySchoolSeries(query: Query) {
  const metric: Metric = isMetric(query.metric) ? query.metric : 'total'
  const deptParam = String(query.departmentId ?? 'all')
  const deptId = departmentFilter(query.departmentId)
  const from = typeof query.from === 'string' && DATE_RE.test(query.from) ? query.from : null
  const to = typeof query.to === 'string' && DATE_RE.test(query.to) ? query.to : null

  const conds = [metricPresent(metric)]
  if (deptId !== null) conds.push(eq(schema.sundaySchoolDepartmentCounts.departmentId, deptId))
  if (from) conds.push(gte(schema.sundaySchoolDepartmentCounts.weekOf, from))
  if (to) conds.push(lte(schema.sundaySchoolDepartmentCounts.weekOf, to))

  const points = db
    .select({
      date: schema.sundaySchoolDepartmentCounts.weekOf,
      value: sql<number>`sum(${metricExpr(metric)})`,
    })
    .from(schema.sundaySchoolDepartmentCounts)
    .where(and(...conds))
    .groupBy(schema.sundaySchoolDepartmentCounts.weekOf)
    .orderBy(asc(schema.sundaySchoolDepartmentCounts.weekOf))
    .all()
  return {metric, departmentId: deptParam, points}
}

// --- Summary tiles ----------------------------------------------------------

/** GET /summary?departmentId=: this-quarter and this-year totals, averages and week counts, per metric. */
export function sundaySchoolSummary(query: Query, now = new Date()) {
  const deptId = departmentFilter(query.departmentId)

  const y = now.getUTCFullYear()
  const quarter = (Math.floor(now.getUTCMonth() / 3) + 1) as Quarter
  const quarterWeeks = sundaysInQuarter(y, quarter)
  const quarterStart = quarterWeeks[0]
  const yearStart = `${y}-01-01`

  function agg(metric: Metric, from: string) {
    const conds = [metricPresent(metric), gte(schema.sundaySchoolDepartmentCounts.weekOf, from)]
    if (deptId !== null) conds.push(eq(schema.sundaySchoolDepartmentCounts.departmentId, deptId))
    const r = db
      .select({
        total: sql<number>`coalesce(sum(${metricExpr(metric)}), 0)`,
        // Weeks, not rows: three departments on one Sunday is one week.
        count: sql<number>`count(distinct ${schema.sundaySchoolDepartmentCounts.weekOf})`,
      })
      .from(schema.sundaySchoolDepartmentCounts)
      .where(and(...conds))
      .get()!
    return {total: r.total, count: r.count, avg: r.count ? Math.round(r.total / r.count) : 0}
  }

  const metrics: Metric[] = ['girls', 'boys', 'total']
  const out: Record<string, {quarter: ReturnType<typeof agg>; year: ReturnType<typeof agg>}> = {}
  for (const m of metrics) out[m] = {quarter: agg(m, quarterStart), year: agg(m, yearStart)}
  return {quarterStart, yearStart, year: y, quarter, metrics: out}
}
