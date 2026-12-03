import {createServerFn} from '@tanstack/react-start'

// Sunday School stats' server functions (docs/conventions/server-functions.md): the same data and
// errors as /api/sunday-school-stats, which the legacy build still calls. The login check and error
// handling come from the global middleware in src/start.ts. Server code is imported inside each
// validator and handler, which the client build drops.

type Query = Record<string, string>
type Body = Record<string, unknown>

// --- Departments ---

/** GET /api/sunday-school-stats/departments */
export const getDepartmentsFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {listDepartments} = await import('../../../server/services/sunday-school-stats')
    return listDepartments(data)
  })

/** POST /api/sunday-school-stats/departments */
export const createDepartmentFn = createServerFn({method: 'POST'})
  .validator(async (data: {name: string}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {createDepartment} = await import('../../../server/services/sunday-school-stats')
    return createDepartment(data)
  })

/** PATCH /api/sunday-school-stats/departments/:id */
export const updateDepartmentFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Body}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => {
    const {updateDepartment} = await import('../../../server/services/sunday-school-stats')
    return updateDepartment(data.id, data.body)
  })

/** DELETE /api/sunday-school-stats/departments/:id */
export const deleteDepartmentFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => {
    const {idInput} = await import('../../../server/start/server-fn-input')
    return idInput(data)
  })
  .handler(async ({data}) => {
    const {deleteDepartment} = await import('../../../server/services/sunday-school-stats')
    return deleteDepartment(data.id)
  })

/** POST /api/sunday-school-stats/departments/reorder */
export const reorderDepartmentsFn = createServerFn({method: 'POST'})
  .validator(async (data: {ids: number[]}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {reorderDepartments} = await import('../../../server/services/sunday-school-stats')
    return reorderDepartments(data)
  })

// --- Years, grid, counts ---

/** GET /api/sunday-school-stats/years */
export const getYearsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listYears} = await import('../../../server/services/sunday-school-stats')
  return listYears()
})

/** GET /api/sunday-school-stats/grid?year=&quarter= */
export const getGridFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {quarterGrid} = await import('../../../server/services/sunday-school-stats')
    return quarterGrid(data)
  })

/** PUT /api/sunday-school-stats/counts */
export const saveCountFn = createServerFn({method: 'POST'})
  .validator(async (data: Body) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {saveCount} = await import('../../../server/services/sunday-school-stats')
    return saveCount(data)
  })

// --- Charts ---

/** GET /api/sunday-school-stats/series */
export const getSsSeriesFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {sundaySchoolSeries} = await import('../../../server/services/sunday-school-stats')
    return sundaySchoolSeries(data)
  })

/** GET /api/sunday-school-stats/summary */
export const getSsSummaryFn = createServerFn({method: 'GET'})
  .validator(async (data: Query) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => {
    const {sundaySchoolSummary} = await import('../../../server/services/sunday-school-stats')
    return sundaySchoolSummary(data)
  })
