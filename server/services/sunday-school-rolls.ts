import {and, asc, eq} from 'drizzle-orm'

import {
  DEFAULT_SHEET_LABELS,
  type Quarter,
  isQuarter,
  quarterTitleLabel,
  scopeBounds,
} from '../../src/lib/sunday-school-roll-core.js'
import {db, schema} from '../db/index.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'

// Sunday School Rolls (CONTEXT.md → Sunday School Roll). Served by server/routes/sunday-school-rolls.ts
// (Express, mounted at /api/schedules/sunday-school-rolls) and, under TanStack Start, by
// src/lib/server-fns/sunday-school-rolls.functions.ts. Expected failures throw HttpError with the
// status and message /api answered with.

type RollRow = typeof schema.sundaySchoolRolls.$inferSelect
type SheetRow = typeof schema.sundaySchoolRollSheets.$inferSelect
type ScheduleStatus = (typeof schema.schedules.$inferSelect)['status']

function rollWithSchedule(id: number) {
  return db
    .select({roll: schema.sundaySchoolRolls, schedule: schema.schedules})
    .from(schema.sundaySchoolRolls)
    .innerJoin(schema.schedules, eq(schema.schedules.id, schema.sundaySchoolRolls.scheduleId))
    .where(eq(schema.sundaySchoolRolls.id, id))
    .get()
}

function foundRoll(id: number) {
  const found = rollWithSchedule(id)
  if (!found) throw notFound('Roll not found')
  return found
}

function sheetsFor(rollId: number): SheetRow[] {
  return db
    .select()
    .from(schema.sundaySchoolRollSheets)
    .where(eq(schema.sundaySchoolRollSheets.rollId, rollId))
    .orderBy(asc(schema.sundaySchoolRollSheets.sortOrder))
    .all()
}

function touch(rollId: number, scheduleId: number) {
  const now = new Date().toISOString()
  db.update(schema.sundaySchoolRolls).set({updatedAt: now}).where(eq(schema.sundaySchoolRolls.id, rollId)).run()
  db.update(schema.schedules).set({updatedAt: now}).where(eq(schema.schedules.id, scheduleId)).run()
}

/** Non-blank lines in a sheet's roster. */
export function scholarCount(scholars: string): number {
  return scholars.split('\n').filter((l) => l.trim() !== '').length
}

export function listSundaySchoolRolls(): (RollRow & {
  scopeLabel: string
  status: ScheduleStatus
  sheetCount: number
  scholarCount: number
})[] {
  const rows = db
    .select({roll: schema.sundaySchoolRolls, schedule: schema.schedules})
    .from(schema.sundaySchoolRolls)
    .innerJoin(schema.schedules, eq(schema.schedules.id, schema.sundaySchoolRolls.scheduleId))
    .all()
  rows.sort((a, b) => (a.roll.year !== b.roll.year ? b.roll.year - a.roll.year : b.roll.quarter - a.roll.quarter))
  return rows.map((r) => {
    const sheets = sheetsFor(r.roll.id)
    return {
      ...r.roll,
      scopeLabel: r.schedule.scopeLabel,
      status: r.schedule.status,
      sheetCount: sheets.length,
      scholarCount: sheets.reduce((n, s) => n + scholarCount(s.scholars), 0),
    }
  })
}

/**
 * Create a Roll for (year, quarter), cloning the most recent Roll's sheets —
 * labels and rosters both. Dates are never copied; they are derived from the
 * new quarter at render time. The first-ever Roll has nothing to copy, so it
 * seeds the five current class labels from a constant. See ADR 0030.
 * Answered with 201.
 */
export function createSundaySchoolRoll(b: {year?: unknown; quarter?: unknown}): RollRow & {
  scopeLabel: string
  status: ScheduleStatus
} {
  const year = Number(b.year)
  const quarter = Number(b.quarter)
  if (!Number.isInteger(year) || year < 1900 || year > 2200 || !isQuarter(quarter)) {
    throw badRequest('year and quarter (1-4) are required')
  }
  const clash = db
    .select()
    .from(schema.sundaySchoolRolls)
    .where(and(eq(schema.sundaySchoolRolls.year, year), eq(schema.sundaySchoolRolls.quarter, quarter)))
    .get()
  if (clash) throw new HttpError(409, 'A roll already exists for that year and quarter', {rollId: clash.id})

  const {scopeStart, scopeEnd} = scopeBounds(year, quarter as Quarter)
  const schedule = db
    .insert(schema.schedules)
    .values({
      scheduleType: 'sunday_school_roll',
      scopeKind: 'date_range',
      scopeStart,
      scopeEnd,
      scopeLabel: quarterTitleLabel(year, quarter as Quarter),
    })
    .returning()
    .get()
  const roll = db.insert(schema.sundaySchoolRolls).values({scheduleId: schedule.id, year, quarter}).returning().get()

  // The latest Roll overall, not the latest *earlier* one: back-filling an
  // old quarter should still start from the roster you have today.
  const prior = db
    .select()
    .from(schema.sundaySchoolRolls)
    .all()
    .filter((r) => r.id !== roll.id)
    .sort((a, b) => (a.year !== b.year ? a.year - b.year : a.quarter - b.quarter))
    .pop()
  const seed = prior
    ? sheetsFor(prior.id).map((s) => ({label: s.label, scholars: s.scholars}))
    : DEFAULT_SHEET_LABELS.map((label) => ({label, scholars: ''}))
  seed.forEach((s, i) =>
    db
      .insert(schema.sundaySchoolRollSheets)
      .values({rollId: roll.id, label: s.label, scholars: s.scholars, sortOrder: i})
      .run(),
  )

  return {...roll, scopeLabel: schedule.scopeLabel, status: schedule.status}
}

export function getSundaySchoolRoll(id: number): RollRow & {
  scopeLabel: string
  status: ScheduleStatus
  sheets: SheetRow[]
} {
  const found = foundRoll(id)
  return {
    ...found.roll,
    scopeLabel: found.schedule.scopeLabel,
    status: found.schedule.status,
    sheets: sheetsFor(id),
  }
}

export function updateSundaySchoolRoll(id: number, b: {status?: unknown}): {ok: true} {
  const found = foundRoll(id)
  if (b.status === 'draft' || b.status === 'final') {
    db.update(schema.schedules)
      .set({status: b.status, updatedAt: new Date().toISOString()})
      .where(eq(schema.schedules.id, found.schedule.id))
      .run()
  }
  return {ok: true}
}

/** DELETE: Express answers 204 with no body. Cascades to the roll and its sheets. */
export function deleteSundaySchoolRoll(id: number): void {
  const found = foundRoll(id)
  db.delete(schema.schedules).where(eq(schema.schedules.id, found.schedule.id)).run()
}

/**
 * Replace the whole sheet list. Small, ordered, and always edited as a set —
 * the same wholesale-replace the Workers' Notes body lists use, so sort_order
 * (which is also the PDF page order) stays consistent with no per-row diffing.
 */
export function saveRollSheets(id: number, b: {sheets?: {label?: unknown; scholars?: unknown}[]}): SheetRow[] {
  const found = foundRoll(id)
  const incoming = b.sheets ?? []
  db.delete(schema.sundaySchoolRollSheets).where(eq(schema.sundaySchoolRollSheets.rollId, id)).run()
  incoming.forEach((s, i) =>
    db
      .insert(schema.sundaySchoolRollSheets)
      .values({rollId: id, label: String(s.label ?? ''), scholars: String(s.scholars ?? ''), sortOrder: i})
      .run(),
  )
  touch(id, found.schedule.id)
  return sheetsFor(id)
}
