import {createServerFn} from '@tanstack/react-start'

import type {SendScheduleImageInput} from '../../../server/services/schedule-send-image'
import type {LogoSlot, SchedulesSettingsUpdate} from '../../../server/services/schedules'

// Schedules' server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/schedules (settings, logos, households, the envelope and Special Music cells, send-image), which
// the legacy build still calls. The login check and error handling come from the global middleware in
// src/start.ts. Server code is imported inside each validator and handler, which the client build
// drops. Fair Booth and Sunday School Rolls, mounted under /api/schedules, have their own files.

// ── Settings ────────────────────────────────────────────────────────────

/** GET /api/schedules/settings. */
export const getSchedulesSettings = createServerFn({method: 'GET'}).handler(async () => {
  const {readSettings} = await import('../../../server/services/schedules')
  return readSettings()
})

/** PUT /api/schedules/settings. */
export const updateSchedulesSettingsFn = createServerFn({method: 'POST'})
  .validator(async (data: SchedulesSettingsUpdate) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as SchedulesSettingsUpdate
  })
  .handler(async ({data}) => {
    const {updateSchedulesSettings} = await import('../../../server/services/schedules')
    return updateSchedulesSettings(data)
  })

/** POST /api/schedules/settings/logo: the image as a data URL in the body. */
export const uploadSchedulesLogoFn = createServerFn({method: 'POST'})
  .validator(async (data: {imageData: string; slot?: LogoSlot}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as {imageData?: string; slot?: LogoSlot}
  })
  .handler(async ({data}) => {
    const {uploadSchedulesLogo} = await import('../../../server/services/schedules')
    return uploadSchedulesLogo(data)
  })

/** POST /api/schedules/send-image: sends the image to each recipient through Messages. */
export const sendScheduleImageFn = createServerFn({method: 'POST'})
  .validator(async (data: SendScheduleImageInput) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as SendScheduleImageInput
  })
  .handler(async ({data}) => {
    const {sendScheduleImage} = await import('../../../server/services/schedule-send-image')
    return sendScheduleImage(data, 'schedules')
  })

// ── Households ─────────────────────────────────────────────────────────

/** GET /api/schedules/households. */
export const getHouseholds = createServerFn({method: 'GET'}).handler(async () => {
  const {listHouseholds} = await import('../../../server/services/schedules')
  return listHouseholds()
})

/** POST /api/schedules/households. */
export const createHouseholdFn = createServerFn({method: 'POST'})
  .validator(async (data: {memberIds: number[]; name?: string}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as {memberIds?: number[]; name?: string}
  })
  .handler(async ({data}) => {
    const {createHousehold} = await import('../../../server/services/schedules')
    return createHousehold(data)
  })

/** PUT /api/schedules/households/:hid. */
export const updateHouseholdFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {memberIds?: number[]; name?: string}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as {memberIds?: number[]; name?: string}}
  })
  .handler(async ({data}) => {
    const {updateHousehold} = await import('../../../server/services/schedules')
    return updateHousehold(data.id, data.body)
  })

/** DELETE /api/schedules/households/:hid. */
export const deleteHouseholdFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteHousehold} = await import('../../../server/services/schedules')
    return deleteHousehold(data.id)
  })

// ── Envelope CRUD ──────────────────────────────────────────────────────

/** GET /api/schedules?type=. */
export const getSchedules = createServerFn({method: 'GET'})
  .validator(async (data: {type?: string} | undefined) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {listSchedules} = await import('../../../server/services/schedules')
    return listSchedules(data.type)
  })

/** GET /api/schedules/:id. */
export const getScheduleFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {getSchedule} = await import('../../../server/services/schedules')
    return getSchedule(data.id)
  })

type ScopeBody = {scopeStart?: string; scopeEnd?: string; scopeLabel?: string}

/** POST /api/schedules (special_music only). */
export const createScheduleFn = createServerFn({method: 'POST'})
  .validator(async (data: ScopeBody & {scheduleType: string}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as ScopeBody & {scheduleType?: string}
  })
  .handler(async ({data}) => {
    const {createSchedule} = await import('../../../server/services/schedules')
    return createSchedule(data)
  })

/** PATCH /api/schedules/:id. */
export const updateScheduleFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {scopeLabel?: string; status?: 'draft' | 'final'}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as {scopeLabel?: string; status?: 'draft' | 'final'}}
  })
  .handler(async ({data}) => {
    const {updateSchedule} = await import('../../../server/services/schedules')
    return updateSchedule(data.id, data.body)
  })

/** DELETE /api/schedules/:id. */
export const deleteScheduleFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteSchedule} = await import('../../../server/services/schedules')
    return deleteSchedule(data.id)
  })

/** POST /api/schedules/:id/duplicate. */
export const duplicateScheduleFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: ScopeBody}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as ScopeBody}
  })
  .handler(async ({data}) => {
    const {duplicateSchedule} = await import('../../../server/services/schedules')
    return duplicateSchedule(data.id, data.body)
  })

// ── Special Music cells ────────────────────────────────────────────────

/** GET /api/schedules/:id/cells. */
export const getSpecialMusicCellsFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {getSpecialMusicCells} = await import('../../../server/services/schedules')
    return getSpecialMusicCells(data.id)
  })

/** DELETE /api/schedules/:id/cells. */
export const clearSpecialMusicCellsFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {clearSpecialMusicCells} = await import('../../../server/services/schedules')
    return clearSpecialMusicCells(data.id)
  })
