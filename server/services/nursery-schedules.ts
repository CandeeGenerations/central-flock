import {and, desc, eq, inArray} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {badRequest, notFound} from '../lib/http-error.js'
import {findForNurserySchedule} from './double-booking.js'
import type {PriorMonthAssignment, ServiceConfig, WorkerWithEligibility} from './nursery-scheduler.js'
import {generateSchedule, getBorrowedPairDates} from './nursery-scheduler.js'
import {workerDisplayName} from './nursery-workers.js'

// Nursery schedules: generate a month, read one with its assignments (and the prior month's carryover
// dates, resolved live), finalize, delete, and edit one assignment. Served by
// server/routes/nursery-schedules.ts (Express, the legacy entry) and, under TanStack Start, by
// src/lib/server-fns/nursery.functions.ts. Expected failures throw HttpError with the status and
// message /api answered with.

const MONTH_NAMES = [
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

function scopeLabelFor(month: number, year: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`
}

function loadWorkers(): WorkerWithEligibility[] {
  const workers = db
    .select({
      worker: schema.nurseryWorkers,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
    })
    .from(schema.nurseryWorkers)
    .innerJoin(schema.people, eq(schema.people.id, schema.nurseryWorkers.personId))
    .where(eq(schema.nurseryWorkers.isActive, true))
    .all()
  const allServices = db.select().from(schema.nurseryWorkerServices).all()

  return workers.map(({worker, firstName, lastName}) => ({
    id: worker.id,
    // The scheduler scores on first name (to avoid pairing two Graces), so it
    // needs the resolved display name, not the nullable override.
    name: workerDisplayName(worker.name, firstName, lastName),
    maxPerMonth: worker.maxPerMonth,
    allowMultiplePerDay: worker.allowMultiplePerDay,
    services: allServices
      .filter((s) => s.workerId === worker.id)
      .map((s) => ({serviceTimeId: s.serviceTimeId, maxPerMonth: s.maxPerMonth})),
  }))
}

// Only active Service Times seed new schedules; a retired one still renders in
// the schedules that already reference it. See docs/adr/0025.
function loadServiceConfig(): ServiceConfig[] {
  return db
    .select({
      serviceTimeId: schema.nurseryServiceConfig.serviceTimeId,
      workerCount: schema.nurseryServiceConfig.workerCount,
      label: schema.serviceTimes.name,
      dayOfWeek: schema.serviceTimes.dayOfWeek,
      sortOrder: schema.serviceTimes.sortOrder,
    })
    .from(schema.nurseryServiceConfig)
    .innerJoin(schema.serviceTimes, eq(schema.serviceTimes.id, schema.nurseryServiceConfig.serviceTimeId))
    .where(eq(schema.serviceTimes.active, true))
    .orderBy(schema.serviceTimes.sortOrder)
    .all()
}

// Returns the prior month's "canonical" schedule for overlap lookup:
// prefer status='final', fall back to most-recently-updated 'draft'.
function findPriorMonthSchedule(priorMonth: number, priorYear: number) {
  const candidates = db
    .select()
    .from(schema.schedules)
    .where(
      and(
        eq(schema.schedules.scheduleType, 'nursery'),
        eq(schema.schedules.month, priorMonth),
        eq(schema.schedules.year, priorYear),
      ),
    )
    .all()
  if (candidates.length === 0) return null
  const finalOne = candidates.find((s) => s.status === 'final')
  if (finalOne) return finalOne
  const drafts = candidates.filter((s) => s.status === 'draft').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
  return drafts[0] ?? null
}

function loadPriorMonthOverlapAssignments(
  month: number,
  year: number,
): {
  borrow: NonNullable<ReturnType<typeof getBorrowedPairDates>>
  priorSchedule: {id: number; status: string} | null
  assignments: PriorMonthAssignment[]
} | null {
  const borrow = getBorrowedPairDates(month, year)
  if (!borrow) return null

  const priorSchedule = findPriorMonthSchedule(borrow.priorMonth, borrow.priorYear)
  if (!priorSchedule) {
    return {borrow, priorSchedule: null, assignments: []}
  }

  const rows = db
    .select()
    .from(schema.nurseryAssignments)
    .where(
      and(
        eq(schema.nurseryAssignments.scheduleId, priorSchedule.id),
        inArray(schema.nurseryAssignments.date, borrow.dates),
      ),
    )
    .all()

  return {
    borrow,
    priorSchedule: {id: priorSchedule.id, status: priorSchedule.status},
    assignments: rows.map((r) => ({date: r.date, serviceTimeId: r.serviceTimeId, slot: r.slot, workerId: r.workerId})),
  }
}

export function loadScheduleWithAssignments(scheduleId: number) {
  const schedule = db
    .select()
    .from(schema.schedules)
    .where(and(eq(schema.schedules.id, scheduleId), eq(schema.schedules.scheduleType, 'nursery')))
    .get()
  if (!schedule || schedule.month == null || schedule.year == null) return null

  const ownAssignments = db
    .select()
    .from(schema.nurseryAssignments)
    .where(eq(schema.nurseryAssignments.scheduleId, scheduleId))
    .all()

  const workers = db
    .select({
      worker: schema.nurseryWorkers,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
    })
    .from(schema.nurseryWorkers)
    .innerJoin(schema.people, eq(schema.people.id, schema.nurseryWorkers.personId))
    .all()
  const workerMap = new Map(
    workers.map(({worker, firstName, lastName}) => [
      worker.id,
      {...worker, displayName: workerDisplayName(worker.name, firstName, lastName)},
    ]),
  )

  const services = db.select().from(schema.serviceTimes).orderBy(schema.serviceTimes.sortOrder).all()

  const overlap = loadPriorMonthOverlapAssignments(schedule.month, schedule.year)
  const carryoverDates = new Set(overlap?.borrow.dates ?? [])

  // Defensive: filter out any persisted rows for carryover dates so live-resolve
  // is the single source of truth even if a row leaked through.
  const nativeAssignments = ownAssignments.filter((a) => !carryoverDates.has(a.date))

  let priorRows: (typeof ownAssignments)[number][] = []
  if (overlap?.priorSchedule) {
    priorRows = db
      .select()
      .from(schema.nurseryAssignments)
      .where(
        and(
          eq(schema.nurseryAssignments.scheduleId, overlap.priorSchedule.id),
          inArray(schema.nurseryAssignments.date, overlap.borrow.dates),
        ),
      )
      .all()
  }

  const enrichedNative = nativeAssignments.map((a) => ({
    ...a,
    workerName: a.workerId ? workerMap.get(a.workerId)?.displayName || null : null,
    isCarryover: false as const,
    sourceScheduleId: null as number | null,
    sourceMonth: null as number | null,
    sourceYear: null as number | null,
  }))

  const enrichedCarryover = priorRows.map((a) => ({
    ...a,
    workerName: a.workerId ? workerMap.get(a.workerId)?.displayName || null : null,
    isCarryover: true as const,
    sourceScheduleId: overlap!.priorSchedule!.id,
    sourceMonth: overlap!.borrow.priorMonth,
    sourceYear: overlap!.borrow.priorYear,
  }))

  return {
    ...schedule,
    services: services.map((st) => ({
      id: st.id,
      label: st.name,
      dayOfWeek: st.dayOfWeek,
      sortOrder: st.sortOrder,
    })),
    // Advisory only — computed live, never stored, and never exported.
    // See docs/adr/0026.
    doubleBookings: findForNurserySchedule(scheduleId),
    assignments: [...enrichedNative, ...enrichedCarryover],
    overlap: overlap
      ? {
          borrowDates: overlap.borrow.dates,
          priorMonth: overlap.borrow.priorMonth,
          priorYear: overlap.borrow.priorYear,
          priorScheduleId: overlap.priorSchedule?.id ?? null,
          priorScheduleStatus: overlap.priorSchedule?.status ?? null,
          missing: overlap.priorSchedule === null,
        }
      : null,
  }
}

// ── Schedule CRUD ────────────────────────────────────────────────────

export function listNurserySchedules() {
  return db
    .select()
    .from(schema.schedules)
    .where(eq(schema.schedules.scheduleType, 'nursery'))
    .orderBy(desc(schema.schedules.year), desc(schema.schedules.month))
    .all()
}

/** POST /api/nursery/schedules/generate: replaces the month's draft, if any, with a new one. */
export function generateNurserySchedule(body: {month?: number; year?: number}) {
  const {month, year} = body
  if (!month || !year || month < 1 || month > 12) throw badRequest('Valid month (1-12) and year are required')

  const workers = loadWorkers()
  const serviceConfig = loadServiceConfig()
  const overlap = loadPriorMonthOverlapAssignments(month, year)
  const slots = generateSchedule(month, year, workers, serviceConfig, overlap?.assignments ?? [])

  // Delete existing draft for this month if one exists
  const existingDraft = db
    .select()
    .from(schema.schedules)
    .where(and(eq(schema.schedules.scheduleType, 'nursery'), eq(schema.schedules.month, month)))
    .all()
    .find((s) => s.year === year && s.status === 'draft')

  if (existingDraft) {
    db.delete(schema.schedules).where(eq(schema.schedules.id, existingDraft.id)).run()
  }

  // Create new schedule envelope
  const schedule = db
    .insert(schema.schedules)
    .values({
      scheduleType: 'nursery',
      scopeKind: 'monthly',
      month,
      year,
      scopeLabel: scopeLabelFor(month, year),
    })
    .returning()
    .get()

  // Bulk insert assignments — skip carryover slots; they're live-resolved at view time.
  for (const slot of slots) {
    if (slot.isCarryover) continue
    db.insert(schema.nurseryAssignments)
      .values({
        scheduleId: schedule.id,
        date: slot.date,
        serviceTimeId: slot.serviceTimeId,
        slot: slot.slot,
        workerId: slot.workerId,
      })
      .run()
  }

  return loadScheduleWithAssignments(schedule.id)
}

export function getNurserySchedule(id: number) {
  const result = loadScheduleWithAssignments(id)
  if (!result) throw notFound('Schedule not found')
  return result
}

export function updateNurseryScheduleStatus(id: number, body: {status?: unknown}) {
  const {status} = body
  if (status !== 'draft' && status !== 'final') throw badRequest('Status must be draft or final')

  const updated = db
    .update(schema.schedules)
    .set({status, updatedAt: new Date().toISOString()})
    .where(and(eq(schema.schedules.id, id), eq(schema.schedules.scheduleType, 'nursery')))
    .returning()
    .get()

  if (!updated) throw notFound('Schedule not found')
  return updated
}

export function deleteNurserySchedule(id: number): {success: true} {
  db.delete(schema.schedules)
    .where(and(eq(schema.schedules.id, id), eq(schema.schedules.scheduleType, 'nursery')))
    .run()
  return {success: true}
}

// ── Assignment Update (manual edit) ──────────────────────────────────

export function updateNurseryAssignment(id: number, body: {workerId: number | null}) {
  const {workerId} = body

  const assignment = db.select().from(schema.nurseryAssignments).where(eq(schema.nurseryAssignments.id, id)).get()
  if (!assignment) throw notFound('Assignment not found')

  // Check schedule is still a draft
  const schedule = db.select().from(schema.schedules).where(eq(schema.schedules.id, assignment.scheduleId)).get()
  if (schedule?.status === 'final') throw badRequest('Cannot edit a finalized schedule')

  const updated = db
    .update(schema.nurseryAssignments)
    .set({workerId})
    .where(eq(schema.nurseryAssignments.id, id))
    .returning()
    .get()

  const workerRow = workerId
    ? db
        .select({
          worker: schema.nurseryWorkers,
          firstName: schema.people.firstName,
          lastName: schema.people.lastName,
        })
        .from(schema.nurseryWorkers)
        .innerJoin(schema.people, eq(schema.people.id, schema.nurseryWorkers.personId))
        .where(eq(schema.nurseryWorkers.id, workerId))
        .get()
    : null
  const workerName = workerRow
    ? workerDisplayName(workerRow.worker.name, workerRow.firstName, workerRow.lastName)
    : null

  return {...updated, workerName}
}
