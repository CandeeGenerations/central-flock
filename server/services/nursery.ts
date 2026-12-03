import {eq} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'
import {workerDisplayName} from './nursery-workers.js'

// Nursery workers and the per-service worker counts. Served by server/routes/nursery.ts (Express, the
// legacy entry) and, under TanStack Start, by src/lib/server-fns/nursery.functions.ts. Expected
// failures throw HttpError with the status and message /api answered with. The schedules are in
// nursery-schedules.ts; sending a schedule image is schedule-send-image.ts.

type WorkerRow = typeof schema.nurseryWorkers.$inferSelect
type WorkerServiceRow = typeof schema.nurseryWorkerServices.$inferSelect
export type NurseryWorkerResult = WorkerRow & {displayName: string; services: WorkerServiceRow[]}

function servicesOf(workerId: number): WorkerServiceRow[] {
  return db.select().from(schema.nurseryWorkerServices).where(eq(schema.nurseryWorkerServices.workerId, workerId)).all()
}

// ── Workers ──────────────────────────────────────────────────────────

export function listNurseryWorkers(): NurseryWorkerResult[] {
  const workers = db
    .select({
      worker: schema.nurseryWorkers,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
    })
    .from(schema.nurseryWorkers)
    .innerJoin(schema.people, eq(schema.people.id, schema.nurseryWorkers.personId))
    .all()
  const workerServices = db.select().from(schema.nurseryWorkerServices).all()

  return workers
    .map(({worker, firstName, lastName}) => ({
      ...worker,
      displayName: workerDisplayName(worker.name, firstName, lastName),
      services: workerServices.filter((ws) => ws.workerId === worker.id),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
}

export interface CreateWorkerBody {
  personId?: unknown
  name?: string | null
  maxPerMonth?: number
  allowMultiplePerDay?: boolean
  services?: {serviceTimeId: number; maxPerMonth?: number | null}[]
}

export function createNurseryWorker(body: CreateWorkerBody): NurseryWorkerResult {
  const {personId, name, maxPerMonth, allowMultiplePerDay, services} = body
  if (!Number.isInteger(personId)) throw badRequest('personId is required — a Nursery Worker is always a contact')
  const pid = personId as number
  const person = db.select().from(schema.people).where(eq(schema.people.id, pid)).get()
  if (!person) throw badRequest('Person not found')
  const existingForPerson = db.select().from(schema.nurseryWorkers).where(eq(schema.nurseryWorkers.personId, pid)).get()
  if (existingForPerson) throw new HttpError(409, 'That person is already a nursery worker')

  const worker = db
    .insert(schema.nurseryWorkers)
    .values({
      personId: pid,
      name: name?.trim() ? name.trim() : null,
      maxPerMonth: maxPerMonth ?? 4,
      allowMultiplePerDay: allowMultiplePerDay ?? false,
    })
    .returning()
    .get()

  if (services && Array.isArray(services)) {
    for (const svc of services) {
      db.insert(schema.nurseryWorkerServices)
        .values({workerId: worker.id, serviceTimeId: svc.serviceTimeId, maxPerMonth: svc.maxPerMonth ?? null})
        .run()
    }
  }

  return {
    ...worker,
    displayName: workerDisplayName(worker.name, person.firstName, person.lastName),
    services: servicesOf(worker.id),
  }
}

export interface UpdateWorkerBody {
  personId?: unknown
  name?: string | null
  maxPerMonth?: number
  allowMultiplePerDay?: boolean
  isActive?: boolean
}

export function updateNurseryWorker(id: number, body: UpdateWorkerBody): NurseryWorkerResult {
  const {personId, name, maxPerMonth, allowMultiplePerDay, isActive} = body

  const existing = db.select().from(schema.nurseryWorkers).where(eq(schema.nurseryWorkers.id, id)).get()
  if (!existing) throw notFound('Worker not found')
  if (personId !== undefined && !Number.isInteger(personId)) throw badRequest('personId must be a contact id')

  const updated = db
    .update(schema.nurseryWorkers)
    .set({
      ...(personId !== undefined && {personId: personId as number}),
      ...(name !== undefined && {name: name?.trim() ? name.trim() : null}),
      ...(maxPerMonth !== undefined && {maxPerMonth}),
      ...(allowMultiplePerDay !== undefined && {allowMultiplePerDay}),
      ...(isActive !== undefined && {isActive}),
      updatedAt: new Date().toISOString(),
    })
    .where(eq(schema.nurseryWorkers.id, id))
    .returning()
    .get()

  const person = db.select().from(schema.people).where(eq(schema.people.id, updated.personId)).get()

  return {
    ...updated,
    displayName: workerDisplayName(updated.name, person?.firstName ?? null, person?.lastName ?? null),
    services: servicesOf(id),
  }
}

export function deleteNurseryWorker(id: number): {success: true} {
  db.delete(schema.nurseryWorkers).where(eq(schema.nurseryWorkers.id, id)).run()
  return {success: true}
}

/**
 * PUT /api/nursery/workers/:id/services: replace the worker's services, skipping unknown service
 * times. Answers the worker row with its services, without displayName (as the route always did).
 */
export function updateNurseryWorkerServices(
  id: number,
  body: {services: {serviceTimeId: number; maxPerMonth: number | null}[]},
): WorkerRow & {services: WorkerServiceRow[]} {
  const {services} = body

  const existing = db.select().from(schema.nurseryWorkers).where(eq(schema.nurseryWorkers.id, id)).get()
  if (!existing) throw notFound('Worker not found')

  const validServiceTimeIds = new Set(
    db
      .select({id: schema.serviceTimes.id})
      .from(schema.serviceTimes)
      .all()
      .map((r) => r.id),
  )

  // Delete all existing service rows for this worker, then re-insert
  db.delete(schema.nurseryWorkerServices).where(eq(schema.nurseryWorkerServices.workerId, id)).run()

  for (const svc of services) {
    if (validServiceTimeIds.has(svc.serviceTimeId)) {
      db.insert(schema.nurseryWorkerServices)
        .values({
          workerId: id,
          serviceTimeId: svc.serviceTimeId,
          maxPerMonth: svc.maxPerMonth ?? null,
        })
        .run()
    }
  }

  return {...existing, services: servicesOf(id)}
}

// ── Service Config ───────────────────────────────────────────────────

export function listNurseryServiceConfig() {
  return db
    .select({
      serviceTimeId: schema.nurseryServiceConfig.serviceTimeId,
      workerCount: schema.nurseryServiceConfig.workerCount,
      label: schema.serviceTimes.name,
      dayOfWeek: schema.serviceTimes.dayOfWeek,
      sortOrder: schema.serviceTimes.sortOrder,
      active: schema.serviceTimes.active,
    })
    .from(schema.nurseryServiceConfig)
    .innerJoin(schema.serviceTimes, eq(schema.serviceTimes.id, schema.nurseryServiceConfig.serviceTimeId))
    .orderBy(schema.serviceTimes.sortOrder)
    .all()
}

export function updateNurseryServiceConfig(serviceTimeId: number, body: {workerCount?: unknown}) {
  const {workerCount} = body
  if (!Number.isInteger(serviceTimeId)) throw badRequest('Invalid service time id')
  if (workerCount !== 1 && workerCount !== 2) throw badRequest('Worker count must be 1 or 2')

  const updated = db
    .update(schema.nurseryServiceConfig)
    .set({workerCount})
    .where(eq(schema.nurseryServiceConfig.serviceTimeId, serviceTimeId))
    .returning()
    .get()

  if (!updated) throw notFound('Service not configured for nursery')
  return updated
}
