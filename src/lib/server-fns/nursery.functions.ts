import {createServerFn} from '@tanstack/react-start'

import type {CreateWorkerBody, UpdateWorkerBody} from '../../../server/services/nursery'
import type {SendScheduleImageInput} from '../../../server/services/schedule-send-image'

// Nursery's server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/nursery (workers, service config, send-image) and /api/nursery/schedules, which the legacy
// build still calls. The login check and error handling come from the global middleware in
// src/start.ts. Server code is imported inside each validator and handler, which the client build
// drops.

// ── Workers ──────────────────────────────────────────────────────────

/** GET /api/nursery/workers. */
export const getNurseryWorkers = createServerFn({method: 'GET'}).handler(async () => {
  const {listNurseryWorkers} = await import('../../../server/services/nursery')
  return listNurseryWorkers()
})

/** POST /api/nursery/workers. */
export const createNurseryWorkerFn = createServerFn({method: 'POST'})
  .validator(async (data: CreateWorkerBody) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as CreateWorkerBody
  })
  .handler(async ({data}) => {
    const {createNurseryWorker} = await import('../../../server/services/nursery')
    return createNurseryWorker(data)
  })

/** PUT /api/nursery/workers/:id. */
export const updateNurseryWorkerFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: UpdateWorkerBody}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as UpdateWorkerBody}
  })
  .handler(async ({data}) => {
    const {updateNurseryWorker} = await import('../../../server/services/nursery')
    return updateNurseryWorker(data.id, data.body)
  })

/** DELETE /api/nursery/workers/:id. */
export const deleteNurseryWorkerFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteNurseryWorker} = await import('../../../server/services/nursery')
    return deleteNurseryWorker(data.id)
  })

type WorkerServicesBody = {services: {serviceTimeId: number; maxPerMonth: number | null}[]}

/** PUT /api/nursery/workers/:id/services. */
export const updateWorkerServicesFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: WorkerServicesBody}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as WorkerServicesBody}
  })
  .handler(async ({data}) => {
    const {updateNurseryWorkerServices} = await import('../../../server/services/nursery')
    return updateNurseryWorkerServices(data.id, data.body)
  })

// ── Service Config ───────────────────────────────────────────────────

/** GET /api/nursery/service-config. */
export const getNurseryServiceConfig = createServerFn({method: 'GET'}).handler(async () => {
  const {listNurseryServiceConfig} = await import('../../../server/services/nursery')
  return listNurseryServiceConfig()
})

/** PUT /api/nursery/service-config/:serviceTimeId (the id goes as `id`). */
export const updateServiceConfigFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {workerCount: number}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {updateNurseryServiceConfig} = await import('../../../server/services/nursery')
    return updateNurseryServiceConfig(data.id, data.body)
  })

// ── Send Schedule as Image ───────────────────────────────────────────

/** POST /api/nursery/send-image: sends the image to each recipient through Messages. */
export const sendNurseryScheduleImageFn = createServerFn({method: 'POST'})
  .validator(async (data: SendScheduleImageInput) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as SendScheduleImageInput
  })
  .handler(async ({data}) => {
    const {sendScheduleImage} = await import('../../../server/services/schedule-send-image')
    return sendScheduleImage(data, 'nursery')
  })

// ── Schedules (/api/nursery/schedules) ───────────────────────────────

/** GET /api/nursery/schedules. */
export const getNurserySchedules = createServerFn({method: 'GET'}).handler(async () => {
  const {listNurserySchedules} = await import('../../../server/services/nursery-schedules')
  return listNurserySchedules()
})

/** POST /api/nursery/schedules/generate. */
export const generateNurseryScheduleFn = createServerFn({method: 'POST'})
  .validator(async (data: {month: number; year: number}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as {month?: number; year?: number}
  })
  .handler(async ({data}) => {
    const {generateNurserySchedule} = await import('../../../server/services/nursery-schedules')
    return generateNurserySchedule(data)
  })

/** GET /api/nursery/schedules/:id. */
export const getNurseryScheduleFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {getNurserySchedule} = await import('../../../server/services/nursery-schedules')
    return getNurserySchedule(data.id)
  })

/** PUT /api/nursery/schedules/:id/status. */
export const updateNurseryScheduleStatusFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {status: 'draft' | 'final'}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {updateNurseryScheduleStatus} = await import('../../../server/services/nursery-schedules')
    return updateNurseryScheduleStatus(data.id, data.body)
  })

/** DELETE /api/nursery/schedules/:id. */
export const deleteNurseryScheduleFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteNurserySchedule} = await import('../../../server/services/nursery-schedules')
    return deleteNurserySchedule(data.id)
  })

/** PATCH /api/nursery/schedules/assignments/:id. */
export const updateNurseryAssignmentFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {workerId: number | null}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as {workerId: number | null}}
  })
  .handler(async ({data}) => {
    const {updateNurseryAssignment} = await import('../../../server/services/nursery-schedules')
    return updateNurseryAssignment(data.id, data.body)
  })
