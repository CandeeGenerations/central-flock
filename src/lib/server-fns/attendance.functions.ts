import {createServerFn} from '@tanstack/react-start'

// Attendance's server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/attendance, which the legacy build still calls. The login check and error handling come from the
// global middleware in src/start.ts. Server code is imported inside each validator and handler, which
// the client build drops. The public recorder link stays on /webhooks/attendance (a server route).

type Query = Record<string, string>
type Body = Record<string, unknown>

// --- Service Times ---

/** GET /api/attendance/service-times */
export const getServiceTimesFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {listServiceTimes} = await import('../../../server/services/attendance')
    return listServiceTimes(data)
  })

/** POST /api/attendance/service-times */
export const createServiceTimeFn = createServerFn({method: 'POST'})
  .validator(async (data: Body) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {createServiceTime} = await import('../../../server/services/attendance')
    return createServiceTime(data)
  })

/** PATCH /api/attendance/service-times/:id */
export const updateServiceTimeFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Body}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {updateServiceTime} = await import('../../../server/services/attendance')
    return updateServiceTime(data.id, data.body)
  })

/** DELETE /api/attendance/service-times/:id */
export const deleteServiceTimeFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteServiceTime} = await import('../../../server/services/attendance')
    return deleteServiceTime(data.id)
  })

/** POST /api/attendance/service-times/reorder */
export const reorderServiceTimesFn = createServerFn({method: 'POST'})
  .validator(async (data: {ids: number[]}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {reorderServiceTimes} = await import('../../../server/services/attendance')
    return reorderServiceTimes(data)
  })

// --- Records ---

/** GET /api/attendance/records */
export const getRecordsFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {listRecords} = await import('../../../server/services/attendance')
    return listRecords(data)
  })

/** PATCH /api/attendance/records/:id: an admin correction. */
export const updateRecordFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Body}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {correctRecord} = await import('../../../server/services/attendance')
    return correctRecord(data.id, data.body)
  })

/** GET /api/attendance/records/:id/history */
export const getRecordHistoryFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {recordHistory} = await import('../../../server/services/attendance')
    return recordHistory(data.id)
  })

// --- Charts ---

/** GET /api/attendance/series */
export const getSeriesFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {attendanceSeries} = await import('../../../server/services/attendance')
    return attendanceSeries(data)
  })

/** GET /api/attendance/summary */
export const getSummaryFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {attendanceSummary} = await import('../../../server/services/attendance')
    return attendanceSummary(data)
  })

// --- Recorders ---

/** GET /api/attendance/config */
export const getAttendanceConfigFn = createServerFn({method: 'GET'}).handler(async () => {
  const {attendanceConfig} = await import('../../../server/services/attendance')
  return attendanceConfig()
})

/** GET /api/attendance/recorders */
export const getRecordersFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listRecorders} = await import('../../../server/services/attendance')
  return listRecorders()
})

/** POST /api/attendance/recorders */
export const createRecorderFn = createServerFn({method: 'POST'})
  .validator(async (data: {name: string}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {createRecorder} = await import('../../../server/services/attendance')
    return createRecorder(data)
  })

/** PATCH /api/attendance/recorders/:id */
export const updateRecorderFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Body}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {updateRecorder} = await import('../../../server/services/attendance')
    return updateRecorder(data.id, data.body)
  })

/** POST /api/attendance/recorders/:id/regenerate */
export const regenerateRecorderTokenFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {regenerateRecorderToken} = await import('../../../server/services/attendance')
    return regenerateRecorderToken(data.id)
  })

/** DELETE /api/attendance/recorders/:id */
export const deleteRecorderFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteRecorder} = await import('../../../server/services/attendance')
    return deleteRecorder(data.id)
  })
