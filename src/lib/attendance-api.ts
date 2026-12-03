import {viaServerFn} from '@/lib/server-fn'
import {
  createRecorderFn,
  createServiceTimeFn,
  deleteRecorderFn,
  deleteServiceTimeFn,
  getAttendanceConfigFn,
  getRecordHistoryFn,
  getRecordersFn,
  getRecordsFn,
  getSeriesFn,
  getServiceTimesFn,
  getSummaryFn,
  regenerateRecorderTokenFn,
  reorderServiceTimesFn,
  updateRecordFn,
  updateRecorderFn,
  updateServiceTimeFn,
} from '@/lib/server-fns/attendance.functions'

// Attendance's API. Under TanStack Start each call is a server function
// (src/lib/server-fns/attendance.functions.ts); the legacy build calls /api/attendance. A query goes to
// the server function as the same string pairs its query string carried, so both read it alike.

const BASE_URL = '/api/attendance'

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

export type Metric = 'attendance' | 'streaming' | 'total'

export interface ServiceTime {
  id: number
  name: string
  dayOfWeek: number
  time: string
  active: boolean
  sortOrder: number
  recordCount: number
}

export interface ServiceRecordRow {
  id: number
  serviceTimeId: number
  serviceTimeName: string
  serviceDate: string
  attendance: number | null
  streaming: number | null
  enteredBy: string | null
  enteredAt: string | null
}

export interface Recorder {
  id: number
  name: string
  token: string
  active: boolean
  editCount: number
}

export interface RecordEdit {
  id: number
  recorderName: string
  /** A tally carries its ±1; a correction wrote the value outright. See ADR-0027. */
  kind: 'tally' | 'correction'
  adjustment: number | null
  attendance: number | null
  streaming: number | null
  createdAt: string
}

export interface SeriesPoint {
  date: string
  value: number
}

export interface SeriesResponse {
  metric: Metric
  serviceTimeId: string
  points: SeriesPoint[]
}

export interface MetricAgg {
  total: number
  count: number
  avg: number
}
export interface SummaryResponse {
  monthStart: string
  yearStart: string
  metrics: Record<Metric, {month: MetricAgg; year: MetricAgg}>
}

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// --- Service Times ---
export const fetchServiceTimes = (includeInactive = false) =>
  viaServerFn<ServiceTime[]>(
    () => getServiceTimesFn({data: includeInactive ? {includeInactive: '1'} : {}}),
    () => request<ServiceTime[]>(`/service-times${includeInactive ? '?includeInactive=1' : ''}`),
  )

// The create and update answers are the service_times row, without recordCount, as /api/attendance
// always sent them; the client type has long claimed a whole ServiceTime.
export const createServiceTime = (data: {name: string; dayOfWeek: number; time: string}) =>
  viaServerFn<ServiceTime>(
    () => createServiceTimeFn({data}) as unknown as Promise<ServiceTime>,
    () => request<ServiceTime>('/service-times', {method: 'POST', body: JSON.stringify(data)}),
  )

export const updateServiceTime = (
  id: number,
  data: Partial<{name: string; dayOfWeek: number; time: string; active: boolean; sortOrder: number}>,
) =>
  viaServerFn<ServiceTime>(
    () => updateServiceTimeFn({data: {id, body: data}}) as unknown as Promise<ServiceTime>,
    () => request<ServiceTime>(`/service-times/${id}`, {method: 'PATCH', body: JSON.stringify(data)}),
  )

export const deleteServiceTime = (id: number) =>
  viaServerFn<{ok: true}>(
    () => deleteServiceTimeFn({data: {id}}),
    () => request<{ok: true}>(`/service-times/${id}`, {method: 'DELETE'}),
  )

export const reorderServiceTimes = (ids: number[]) =>
  viaServerFn<{ok: true}>(
    () => reorderServiceTimesFn({data: {ids}}),
    () => request<{ok: true}>('/service-times/reorder', {method: 'POST', body: JSON.stringify({ids})}),
  )

// --- Records ---
export const fetchRecords = (params: {serviceTimeId?: number | null; from?: string; to?: string; limit?: number}) => {
  const q = new URLSearchParams()
  if (params.serviceTimeId) q.set('serviceTimeId', String(params.serviceTimeId))
  if (params.from) q.set('from', params.from)
  if (params.to) q.set('to', params.to)
  if (params.limit) q.set('limit', String(params.limit))
  return viaServerFn<ServiceRecordRow[]>(
    () => getRecordsFn({data: Object.fromEntries(q)}),
    () => request<ServiceRecordRow[]>(`/records?${q.toString()}`),
  )
}

// The answer is {id, attendance, streaming, enteredBy}, as /api/attendance always sent it.
export const updateRecord = (id: number, data: {attendance?: number | null; streaming?: number | null}) =>
  viaServerFn<ServiceRecordRow>(
    () => updateRecordFn({data: {id, body: data}}) as Promise<ServiceRecordRow>,
    () => request<ServiceRecordRow>(`/records/${id}`, {method: 'PATCH', body: JSON.stringify(data)}),
  )

// --- Charts ---
export const fetchSeries = (params: {metric: Metric; serviceTimeId: string; from?: string; to?: string}) => {
  const q = new URLSearchParams({metric: params.metric, serviceTimeId: params.serviceTimeId})
  if (params.from) q.set('from', params.from)
  if (params.to) q.set('to', params.to)
  return viaServerFn<SeriesResponse>(
    () => getSeriesFn({data: Object.fromEntries(q)}),
    () => request<SeriesResponse>(`/series?${q.toString()}`),
  )
}

export const fetchSummary = (serviceTimeId: string) =>
  viaServerFn<SummaryResponse>(
    () => getSummaryFn({data: {serviceTimeId}}) as Promise<SummaryResponse>,
    () => request<SummaryResponse>(`/summary?serviceTimeId=${encodeURIComponent(serviceTimeId)}`),
  )

export const fetchRecordHistory = (recordId: number) =>
  viaServerFn<RecordEdit[]>(
    () => getRecordHistoryFn({data: {id: recordId}}),
    () => request<RecordEdit[]>(`/records/${recordId}/history`),
  )

// --- Recorders ---
export const fetchAttendanceConfig = () =>
  viaServerFn<{publicUrlBase: string}>(
    () => getAttendanceConfigFn(),
    () => request<{publicUrlBase: string}>('/config'),
  )

export const fetchRecorders = () =>
  viaServerFn<Recorder[]>(
    () => getRecordersFn(),
    () => request<Recorder[]>('/recorders'),
  )

// The create, update and regenerate answers are the recorders row, without editCount, as
// /api/attendance always sent them.
export const createRecorder = (name: string) =>
  viaServerFn<Recorder>(
    () => createRecorderFn({data: {name}}) as unknown as Promise<Recorder>,
    () => request<Recorder>('/recorders', {method: 'POST', body: JSON.stringify({name})}),
  )

export const updateRecorder = (id: number, data: Partial<{name: string; active: boolean}>) =>
  viaServerFn<Recorder>(
    () => updateRecorderFn({data: {id, body: data}}) as unknown as Promise<Recorder>,
    () => request<Recorder>(`/recorders/${id}`, {method: 'PATCH', body: JSON.stringify(data)}),
  )

export const regenerateRecorderToken = (id: number) =>
  viaServerFn<Recorder>(
    () => regenerateRecorderTokenFn({data: {id}}) as unknown as Promise<Recorder>,
    () => request<Recorder>(`/recorders/${id}/regenerate`, {method: 'POST'}),
  )

export const deleteRecorder = (id: number) =>
  viaServerFn<{ok: true}>(
    () => deleteRecorderFn({data: {id}}),
    () => request<{ok: true}>(`/recorders/${id}`, {method: 'DELETE'}),
  )
