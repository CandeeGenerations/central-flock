import {createServerFn} from '@tanstack/react-start'

// Sunday School Rolls' server functions (docs/conventions/server-functions.md): the same data and
// errors as /api/schedules/sunday-school-rolls, which the legacy build still calls. The login check
// and error handling come from the global middleware in src/start.ts. Server code is imported inside
// each validator and handler, which the client build drops.

/** GET /api/schedules/sunday-school-rolls. */
export const getSundaySchoolRolls = createServerFn({method: 'GET'}).handler(async () => {
  const {listSundaySchoolRolls} = await import('../../../server/services/sunday-school-rolls')
  return listSundaySchoolRolls()
})

/** GET /api/schedules/sunday-school-rolls/:id. */
export const getSundaySchoolRollFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {getSundaySchoolRoll} = await import('../../../server/services/sunday-school-rolls')
    return getSundaySchoolRoll(data.id)
  })

/** POST /api/schedules/sunday-school-rolls. */
export const createSundaySchoolRollFn = createServerFn({method: 'POST'})
  .validator(async (data: {year: number; quarter: number}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {createSundaySchoolRoll} = await import('../../../server/services/sunday-school-rolls')
    return createSundaySchoolRoll(data)
  })

/** PATCH /api/schedules/sunday-school-rolls/:id. */
export const updateSundaySchoolRollFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {status?: 'draft' | 'final'}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {updateSundaySchoolRoll} = await import('../../../server/services/sunday-school-rolls')
    return updateSundaySchoolRoll(data.id, data.body)
  })

/** DELETE /api/schedules/sunday-school-rolls/:id (Express answers 204, no body). */
export const deleteSundaySchoolRollFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteSundaySchoolRoll} = await import('../../../server/services/sunday-school-rolls')
    deleteSundaySchoolRoll(data.id)
  })

type SheetsBody = {sheets?: {label?: unknown; scholars?: unknown}[]}

/** PUT /api/schedules/sunday-school-rolls/:id/sheets: replaces the whole sheet list. */
export const saveRollSheetsFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {sheets: {label: string; scholars: string}[]}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    const {id, body} = idWithBodyInput(data)
    return {id, body: body as SheetsBody}
  })
  .handler(async ({data}) => {
    const {saveRollSheets} = await import('../../../server/services/sunday-school-rolls')
    return saveRollSheets(data.id, data.body)
  })
