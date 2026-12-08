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

// Attendance's API. Each call is a server function (src/lib/server-fns/attendance.functions.ts). A
// query goes to the server function as the same string pairs its query string carried.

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
  getServiceTimesFn({data: includeInactive ? {includeInactive: '1'} : {}})

// The create and update answers are the service_times row, without recordCount, as /api/attendance
// always sent them; the client type has long claimed a whole ServiceTime.
export const createServiceTime = (data: {name: string; dayOfWeek: number; time: string}) =>
  createServiceTimeFn({data}) as unknown as Promise<ServiceTime>

export const updateServiceTime = (
  id: number,
  data: Partial<{name: string; dayOfWeek: number; time: string; active: boolean; sortOrder: number}>,
) => updateServiceTimeFn({data: {id, body: data}}) as unknown as Promise<ServiceTime>

export const deleteServiceTime = (id: number) => deleteServiceTimeFn({data: {id}})

export const reorderServiceTimes = (ids: number[]) => reorderServiceTimesFn({data: {ids}})

// --- Records ---
export const fetchRecords = (params: {serviceTimeId?: number | null; from?: string; to?: string; limit?: number}) => {
  const q = new URLSearchParams()
  if (params.serviceTimeId) q.set('serviceTimeId', String(params.serviceTimeId))
  if (params.from) q.set('from', params.from)
  if (params.to) q.set('to', params.to)
  if (params.limit) q.set('limit', String(params.limit))
  return getRecordsFn({data: Object.fromEntries(q)})
}

// The answer is {id, attendance, streaming, enteredBy}, as /api/attendance always sent it.
export const updateRecord = (id: number, data: {attendance?: number | null; streaming?: number | null}) =>
  updateRecordFn({data: {id, body: data}}) as Promise<ServiceRecordRow>

// --- Charts ---
export const fetchSeries = (params: {metric: Metric; serviceTimeId: string; from?: string; to?: string}) => {
  const q = new URLSearchParams({metric: params.metric, serviceTimeId: params.serviceTimeId})
  if (params.from) q.set('from', params.from)
  if (params.to) q.set('to', params.to)
  return getSeriesFn({data: Object.fromEntries(q)})
}

export const fetchSummary = (serviceTimeId: string) => getSummaryFn({data: {serviceTimeId}}) as Promise<SummaryResponse>

export const fetchRecordHistory = (recordId: number) => getRecordHistoryFn({data: {id: recordId}})

// --- Recorders ---
export const fetchAttendanceConfig = () => getAttendanceConfigFn()

export const fetchRecorders = () => getRecordersFn()

// The create, update and regenerate answers are the recorders row, without editCount, as
// /api/attendance always sent them.
export const createRecorder = (name: string) => createRecorderFn({data: {name}}) as unknown as Promise<Recorder>

export const updateRecorder = (id: number, data: Partial<{name: string; active: boolean}>) =>
  updateRecorderFn({data: {id, body: data}}) as unknown as Promise<Recorder>

export const regenerateRecorderToken = (id: number) =>
  regenerateRecorderTokenFn({data: {id}}) as unknown as Promise<Recorder>

export const deleteRecorder = (id: number) => deleteRecorderFn({data: {id}})
