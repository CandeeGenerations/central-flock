import {createServerFn} from '@tanstack/react-start'

import type {RosterAttrsBody, SignupBody} from '../../../server/services/fair-booth'

// Fair Booth's server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/schedules/fair-booth, which the legacy build still calls. The login check and error handling
// come from the global middleware in src/start.ts. Server code is imported inside each validator and
// handler, which the client build drops.
//
// "Send now" calls the same service as the route (sendReminderRunNow → fireReminderRun), which moves
// the Run to completed before the text is queued, so neither a second click nor the reminder poller
// can send it twice. The poller itself runs from the start-up hook only (docs/conventions/schedulers.md).

/** `{id, <other>}` from an object input: two path parameters, read as Number(req.params.x) read them. */
function twoIds<K extends string>(fields: Record<string, unknown>, other: K): {id: number} & Record<K, number> {
  return {id: Number(fields.id), [other]: Number(fields[other])} as {id: number} & Record<K, number>
}

// ── Envelope CRUD ──────────────────────────────────────────────────────

/** GET /api/schedules/fair-booth. */
export const getFairBoothSchedules = createServerFn({method: 'GET'}).handler(async () => {
  const {listFairBoothSchedules} = await import('../../../server/services/fair-booth')
  return listFairBoothSchedules()
})

/** GET /api/schedules/fair-booth/:id. */
export const getFairBoothScheduleFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {getFairBoothSchedule} = await import('../../../server/services/fair-booth')
    return getFairBoothSchedule(data.id)
  })

/** POST /api/schedules/fair-booth. */
export const createFairBoothScheduleFn = createServerFn({method: 'POST'})
  .validator(async (data: {scopeStart: string; scopeLabel?: string}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as {scopeStart?: string; scopeLabel?: string}
  })
  .handler(async ({data}) => {
    const {createFairBoothSchedule} = await import('../../../server/services/fair-booth')
    return createFairBoothSchedule(data)
  })

/** PATCH /api/schedules/fair-booth/:id. */
export const updateFairBoothScheduleFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {scopeStart?: string; scopeLabel?: string}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as {scopeStart?: string; scopeLabel?: string}}
  })
  .handler(async ({data}) => {
    const {updateFairBoothSchedule} = await import('../../../server/services/fair-booth')
    return updateFairBoothSchedule(data.id, data.body)
  })

/** DELETE /api/schedules/fair-booth/:id. */
export const deleteFairBoothScheduleFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteFairBoothSchedule} = await import('../../../server/services/fair-booth')
    return deleteFairBoothSchedule(data.id)
  })

// ── Roster attrs ───────────────────────────────────────────────────────

/** PUT /api/schedules/fair-booth/:id/roster-attrs/:personId (201 on create under Express). */
export const upsertFairBoothRosterAttrsFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; personId: number; body: RosterAttrsBody}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    const fields = objectInput(data)
    return {...twoIds(fields, 'personId'), body: objectInput(fields.body) as RosterAttrsBody}
  })
  .handler(async ({data}) => {
    const {upsertRosterAttrs} = await import('../../../server/services/fair-booth')
    return upsertRosterAttrs(data.id, data.personId, data.body).row
  })

/** DELETE /api/schedules/fair-booth/:id/roster-attrs/:personId. */
export const deleteFairBoothRosterAttrsFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; personId: number}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return twoIds(objectInput(data), 'personId')
  })
  .handler(async ({data}) => {
    const {deleteRosterAttrs} = await import('../../../server/services/fair-booth')
    return deleteRosterAttrs(data.id, data.personId)
  })

// ── Signups ────────────────────────────────────────────────────────────

/** POST /api/schedules/fair-booth/:id/signups. */
export const createFairBoothSignupFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: SignupBody}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as unknown as SignupBody}
  })
  .handler(async ({data}) => {
    const {createSignup} = await import('../../../server/services/fair-booth')
    return createSignup(data.id, data.body)
  })

/** PUT /api/schedules/fair-booth/:id/signups/:signupId. */
export const updateFairBoothSignupFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; signupId: number; body: Partial<SignupBody>}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    const fields = objectInput(data)
    return {...twoIds(fields, 'signupId'), body: objectInput(fields.body) as Partial<SignupBody>}
  })
  .handler(async ({data}) => {
    const {updateSignup} = await import('../../../server/services/fair-booth')
    return updateSignup(data.id, data.signupId, data.body)
  })

/** DELETE /api/schedules/fair-booth/:id/signups/:signupId. */
export const deleteFairBoothSignupFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; signupId: number}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return twoIds(objectInput(data), 'signupId')
  })
  .handler(async ({data}) => {
    const {deleteSignup} = await import('../../../server/services/fair-booth')
    return deleteSignup(data.id, data.signupId)
  })

/** POST /api/schedules/fair-booth/:id/signups/:signupId/move. */
export const moveFairBoothSignupFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; signupId: number; direction: 'up' | 'down'}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    const fields = objectInput(data)
    return {...twoIds(fields, 'signupId'), direction: fields.direction}
  })
  .handler(async ({data}) => {
    const {moveSignup} = await import('../../../server/services/fair-booth')
    return moveSignup(data.signupId, data.direction)
  })

/** POST /api/schedules/fair-booth/:id/signups/:signupId/row. */
export const rowFairBoothSignupFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; signupId: number; direction: 'up' | 'down' | 'reset'}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    const fields = objectInput(data)
    return {...twoIds(fields, 'signupId'), direction: fields.direction}
  })
  .handler(async ({data}) => {
    const {moveSignupRow} = await import('../../../server/services/fair-booth')
    return moveSignupRow(data.signupId, data.direction)
  })

// ── Reminder Runs ──────────────────────────────────────────────────────

/** GET /api/schedules/fair-booth/:id/reminders. */
export const getFairBoothReminders = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {listReminderRuns} = await import('../../../server/services/fair-booth')
    return listReminderRuns(data.id)
  })

/** POST /api/schedules/fair-booth/:id/reminders: queue one Run per fair day (idempotent). */
export const queueFairBoothRemindersFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {templateId?: number}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as {templateId?: number}}
  })
  .handler(async ({data}) => {
    const {queueReminderRuns} = await import('../../../server/services/fair-booth')
    return queueReminderRuns(data.id, data.body)
  })

/** GET /api/schedules/fair-booth/reminders/:runId/preview. */
export const getFairBoothReminderPreview = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {previewReminderRun} = await import('../../../server/services/fair-booth')
    return previewReminderRun(data.id)
  })

/** POST /api/schedules/fair-booth/reminders/:runId/cancel. */
export const cancelFairBoothReminderFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {cancelReminderRun} = await import('../../../server/services/fair-booth')
    return cancelReminderRun(data.id)
  })

/** POST /api/schedules/fair-booth/reminders/:runId/reschedule. */
export const rescheduleFairBoothReminderFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {rescheduleReminderRun} = await import('../../../server/services/fair-booth')
    return rescheduleReminderRun(data.id)
  })

/** POST /api/schedules/fair-booth/reminders/:runId/send-now. */
export const sendFairBoothReminderNowFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {sendReminderRunNow} = await import('../../../server/services/fair-booth')
    return sendReminderRunNow(data.id)
  })
