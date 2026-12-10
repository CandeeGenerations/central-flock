import {createServerFn} from '@tanstack/react-start'

import {pageInput} from './validate'

// Calendar Print's server functions (docs/conventions/server-functions.md): the same data and errors
// as /api/calendar-print under Express. Server code is imported inside each validator and handler,
// which the client build drops. The print views render in the browser from these reads; there is no
// file response.

const service = () => import('../../../server/services/calendar-print')

async function fields(data: unknown): Promise<Record<string, unknown>> {
  const {objectInput} = await import('../../../server/start/server-fn-input')
  return objectInput(data)
}

async function id(data: unknown) {
  const {idInput} = await import('../../../server/start/server-fn-input')
  return idInput(data)
}

async function idWithBody(data: unknown) {
  const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
  return idWithBodyInput(data)
}

/** `{year, month}` path parameters, read as `Number(req.params.…)`. */
async function yearMonth(data: unknown) {
  const f = await fields(data)
  return {year: Number(f.year), month: Number(f.month)}
}

/** `{year, month, body}`. */
async function yearMonthWithBody(data: unknown) {
  const f = await fields(data)
  return {year: Number(f.year), month: Number(f.month), body: await fields(f.body)}
}

// --- Pages --------------------------------------------------------------------------------------

export const getCalendarPrintPageFn = createServerFn({method: 'GET'})
  .validator((data: {year: number; month: number}) => yearMonth(data))
  .handler(async ({data}) => (await service()).getCalendarPrintPage(data.year, data.month))

export const updateCalendarPrintPageFn = createServerFn({method: 'POST'})
  .validator((data: {year: number; month: number; body: object}) => yearMonthWithBody(data))
  .handler(async ({data}) => (await service()).updateCalendarPrintPage(data.year, data.month, data.body))

// --- Events -------------------------------------------------------------------------------------

export const createCalendarPrintEventFn = createServerFn({method: 'POST'})
  .validator((data: {year: number; month: number; body: object}) => yearMonthWithBody(data))
  .handler(async ({data}) => (await service()).createCalendarPrintEvent(data.year, data.month, data.body))

export const updateCalendarPrintEventFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: object}) => idWithBody(data))
  .handler(async ({data}) => (await service()).updateCalendarPrintEvent(data.id, data.body))

export const deleteCalendarPrintEventFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).deleteCalendarPrintEvent(data.id))

// --- Normal Schedule and Day Overrides ----------------------------------------------------------

export const getCalendarPrintDefaultScheduleFn = createServerFn({method: 'GET'}).handler(async () =>
  (await service()).getDefaultSchedule(),
)

export const updateCalendarPrintDefaultScheduleFn = createServerFn({method: 'POST'})
  .validator((data: {items: object[]}) => fields(data))
  .handler(async ({data}) => (await service()).saveDefaultSchedule(data))

/** POST /api/calendar-print/:year/:month/day-overrides: the row (Express also says 201 vs 200). */
export const upsertCalendarPrintDayOverrideFn = createServerFn({method: 'POST'})
  .validator((data: {year: number; month: number; body: object}) => yearMonthWithBody(data))
  .handler(async ({data}) => (await service()).upsertCalendarPrintDayOverride(data.year, data.month, data.body).row)

export const applyCalendarPrintDayOverrideFn = createServerFn({method: 'POST'})
  .validator((data: {year: number; month: number; body: object}) => yearMonthWithBody(data))
  .handler(async ({data}) => (await service()).applyCalendarPrintDayOverride(data.year, data.month, data.body))

export const deleteCalendarPrintDayOverrideFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).deleteCalendarPrintDayOverride(data.id))

// --- History (docs/adr/0041) --------------------------------------------------------------------

export const getCalendarPrintHistoryFn = createServerFn({method: 'GET'})
  .validator(pageInput)
  .handler(async ({data}) => (await service()).getCalendarPrintHistory(data))

export const undoCalendarPrintFn = createServerFn({method: 'POST'}).handler(async () =>
  (await service()).undoCalendarPrint(),
)

export const redoCalendarPrintFn = createServerFn({method: 'POST'}).handler(async () =>
  (await service()).redoCalendarPrint(),
)

export const restoreCalendarPrintFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).restoreCalendarPrint(data.id))

// --- Year Copy ----------------------------------------------------------------------------------

/** GET /api/calendar-print/year-copy/preview?from=&to=: the years as the query string carried them. */
export const getYearCopyPreviewFn = createServerFn({method: 'GET'})
  .validator(async (data: {from: string; to: string}) => {
    const {queryInput} = await import('../../../server/start/server-fn-input')
    return queryInput(data)
  })
  .handler(async ({data}) => (await service()).getYearCopyPreview(data))

export const runYearCopyFn = createServerFn({method: 'POST'})
  .validator((data: {from: number; to: number}) => fields(data))
  .handler(async ({data}) => (await service()).copyCalendarPrintYear(data))
