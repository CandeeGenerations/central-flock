import {viaServerFn} from '@/lib/server-fn'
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

// Sunday School stats' API. Under TanStack Start each call is a server function
// (src/lib/server-fns/sunday-school-stats.functions.ts); the legacy build calls /api/sunday-school-stats.
// A query goes to the server function as the same string pairs its query string carried.

const BASE_URL = '/api/sunday-school-stats'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${url}`, {
    credentials: 'include',
    headers: {'Content-Type': 'application/json'},
    ...options,
  })
  if (res.status === 401) {
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || `Request failed: ${res.status}`)
  }
  return res.json()
}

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
  viaServerFn<SundaySchoolDepartment[]>(
    () => getDepartmentsFn({data: includeInactive ? {includeInactive: '1'} : {}}),
    () => request<SundaySchoolDepartment[]>(`/departments${includeInactive ? '?includeInactive=1' : ''}`),
  )

// The create and update answers are the department row, without countCount, as
// /api/sunday-school-stats always sent them; the client type has long claimed the list's shape.
export const createDepartment = (name: string) =>
  viaServerFn<SundaySchoolDepartment>(
    () => createDepartmentFn({data: {name}}) as unknown as Promise<SundaySchoolDepartment>,
    () => request<SundaySchoolDepartment>('/departments', {method: 'POST', body: JSON.stringify({name})}),
  )

export const updateDepartment = (id: number, data: Partial<{name: string; active: boolean; sortOrder: number}>) =>
  viaServerFn<SundaySchoolDepartment>(
    () => updateDepartmentFn({data: {id, body: data}}) as unknown as Promise<SundaySchoolDepartment>,
    () => request<SundaySchoolDepartment>(`/departments/${id}`, {method: 'PATCH', body: JSON.stringify(data)}),
  )

export const deleteDepartment = (id: number) =>
  viaServerFn<{ok: true}>(
    () => deleteDepartmentFn({data: {id}}),
    () => request<{ok: true}>(`/departments/${id}`, {method: 'DELETE'}),
  )

export const reorderDepartments = (ids: number[]) =>
  viaServerFn<{ok: true}>(
    () => reorderDepartmentsFn({data: {ids}}),
    () => request<{ok: true}>('/departments/reorder', {method: 'POST', body: JSON.stringify({ids})}),
  )

// --- Years ---
/** Years with data, plus this year and next. Newest first. */
export const fetchYears = () =>
  viaServerFn<number[]>(
    () => getYearsFn(),
    () => request<number[]>('/years'),
  )

// --- Grid ---
export const fetchGrid = (year: number, quarter: number) =>
  viaServerFn<GridResponse>(
    () => getGridFn({data: {year: String(year), quarter: String(quarter)}}),
    () => request<GridResponse>(`/grid?year=${year}&quarter=${quarter}`),
  )

export const saveCount = (data: {weekOf: string; departmentId: number; girls: number | null; boys: number | null}) =>
  viaServerFn<DepartmentCount>(
    () => saveCountFn({data}),
    () => request<DepartmentCount>('/counts', {method: 'PUT', body: JSON.stringify(data)}),
  )

// --- Charts ---
export const fetchSsSeries = (params: {metric: SsMetric; departmentId: string; from?: string; to?: string}) => {
  const q = new URLSearchParams({metric: params.metric, departmentId: params.departmentId})
  if (params.from) q.set('from', params.from)
  if (params.to) q.set('to', params.to)
  return viaServerFn<SsSeriesResponse>(
    () => getSsSeriesFn({data: Object.fromEntries(q)}),
    () => request<SsSeriesResponse>(`/series?${q.toString()}`),
  )
}

export const fetchSsSummary = (departmentId: string) =>
  viaServerFn<SsSummaryResponse>(
    () => getSsSummaryFn({data: {departmentId}}) as Promise<SsSummaryResponse>,
    () => request<SsSummaryResponse>(`/summary?departmentId=${encodeURIComponent(departmentId)}`),
  )
