import {
  createDepartmentFn,
  deleteDepartmentFn,
  getDepartmentsFn,
  getGridFn,
  getSsSeriesFn,
  getSsSummaryFn,
  getYearsFn,
  reorderDepartmentsFn,
  saveCountFn,
  updateDepartmentFn,
} from '@/lib/server-fns/sunday-school-stats.functions'

// Sunday School stats' API. Each call is a server function
// (src/lib/server-fns/sunday-school-stats.functions.ts). A query goes to the server function as the
// same string pairs its query string carried.

/** Girls, Boys, or their sum. Never "attendance" — that word means the usher's count. */
export type SsMetric = 'girls' | 'boys' | 'total'

export const SS_METRIC_LABELS: Record<SsMetric, string> = {girls: 'Girls', boys: 'Boys', total: 'Total'}

export interface SundaySchoolDepartment {
  id: number
  name: string
  active: boolean
  sortOrder: number
  countCount: number
}

/** One cell of the grid. girls/boys null means blank, which is not zero. */
export interface DepartmentCount {
  weekOf: string
  departmentId: number
  girls: number | null
  boys: number | null
}

export interface GridResponse {
  year: number
  quarter: number
  /** Every Sunday in the quarter, derived — 12, 13 or 14 of them. */
  weeks: string[]
  departments: Pick<SundaySchoolDepartment, 'id' | 'name' | 'active' | 'sortOrder'>[]
  counts: DepartmentCount[]
}

export interface SsSeriesResponse {
  metric: SsMetric
  departmentId: string
  points: {date: string; value: number}[]
}

export interface SsMetricAgg {
  total: number
  count: number
  avg: number
}

export interface SsSummaryResponse {
  quarterStart: string
  yearStart: string
  year: number
  quarter: number
  metrics: Record<SsMetric, {quarter: SsMetricAgg; year: SsMetricAgg}>
}

// --- Departments ---
export const fetchDepartments = (includeInactive = false) =>
  getDepartmentsFn({data: includeInactive ? {includeInactive: '1'} : {}})

// The create and update answers are the department row, without countCount, as
// /api/sunday-school-stats always sent them; the client type has long claimed the list's shape.
export const createDepartment = (name: string) =>
  createDepartmentFn({data: {name}}) as unknown as Promise<SundaySchoolDepartment>

export const updateDepartment = (id: number, data: Partial<{name: string; active: boolean; sortOrder: number}>) =>
  updateDepartmentFn({data: {id, body: data}}) as unknown as Promise<SundaySchoolDepartment>

export const deleteDepartment = (id: number) => deleteDepartmentFn({data: {id}})

export const reorderDepartments = (ids: number[]) => reorderDepartmentsFn({data: {ids}})

// --- Years ---
/** Years with data, plus this year and next. Newest first. */
export const fetchYears = () => getYearsFn()

// --- Grid ---
export const fetchGrid = (year: number, quarter: number) =>
  getGridFn({data: {year: String(year), quarter: String(quarter)}})

export const saveCount = (data: {weekOf: string; departmentId: number; girls: number | null; boys: number | null}) =>
  saveCountFn({data})

// --- Charts ---
export const fetchSsSeries = (params: {metric: SsMetric; departmentId: string; from?: string; to?: string}) => {
  const q = new URLSearchParams({metric: params.metric, departmentId: params.departmentId})
  if (params.from) q.set('from', params.from)
  if (params.to) q.set('to', params.to)
  return getSsSeriesFn({data: Object.fromEntries(q)})
}

export const fetchSsSummary = (departmentId: string) =>
  getSsSummaryFn({data: {departmentId}}) as Promise<SsSummaryResponse>
