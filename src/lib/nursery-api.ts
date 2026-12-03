import {viaServerFn} from '@/lib/server-fn'
import {
  createNurseryWorkerFn,
  deleteNurseryScheduleFn,
  deleteNurseryWorkerFn,
  generateNurseryScheduleFn,
  getNurseryScheduleFn,
  getNurserySchedules,
  getNurseryServiceConfig,
  getNurseryWorkers,
  sendNurseryScheduleImageFn,
  updateNurseryAssignmentFn,
  updateNurseryScheduleStatusFn,
  updateNurseryWorkerFn,
  updateServiceConfigFn,
  updateWorkerServicesFn,
} from '@/lib/server-fns/nursery.functions'

// Each call goes to its server function under TanStack Start and to /api/nursery (Express) in the
// legacy build (src/lib/server-fn.ts). Names, signatures and return types are as before, so the
// queryOptions factories in src/lib/queries/nursery.ts and their callers don't change.

const BASE_URL = '/api'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${url}`, {
    credentials: 'include',
    headers: {'Content-Type': 'application/json'},
    ...options,
  })
  if (res.status === 401 && !url.startsWith('/auth/')) {
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || `Request failed: ${res.status}`)
  }
  return res.json()
}

// ── Types ────────────────────────────────────────────────────────────

// Services are identified by service_times.id — the app's single service
// vocabulary. See docs/adr/0025.
export interface WorkerService {
  id: number
  workerId: number
  serviceTimeId: number
  maxPerMonth: number | null
}

export interface NurseryWorker {
  id: number
  personId: number
  // Nullable override for what the printed roster shows; `displayName` is the
  // resolved value the UI should render.
  name: string | null
  displayName: string
  maxPerMonth: number
  allowMultiplePerDay: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
  services: WorkerService[]
}

export interface ServiceConfig {
  serviceTimeId: number
  label: string
  dayOfWeek: number
  workerCount: number
  sortOrder: number
  active: boolean
}

// A Nursery Worker in the nursery for a service she is also singing in.
// Advisory only, derived live, never printed. See docs/adr/0026.
export interface DoubleBooking {
  personId: number
  personName: string
  date: string
  serviceTimeId: number
  serviceName: string
  nurseryAssignmentId: number
  nurseryWorkerId: number
  nurserySlot: number
  specialMusicId: number
  specialMusicTitle: string | null
}

export interface NurserySchedule {
  id: number
  month: number
  year: number
  status: 'draft' | 'final'
  createdAt: string
  updatedAt: string
}

export interface NurseryAssignment {
  id: number
  scheduleId: number
  date: string
  serviceTimeId: number
  slot: number
  workerId: number | null
  workerName: string | null
  isCarryover: boolean
  sourceScheduleId: number | null
  sourceMonth: number | null
  sourceYear: number | null
}

export interface ScheduleOverlapInfo {
  borrowDates: string[]
  priorMonth: number
  priorYear: number
  priorScheduleId: number | null
  priorScheduleStatus: 'draft' | 'final' | null
  missing: boolean
}

export interface ScheduleService {
  id: number
  label: string
  dayOfWeek: number
  sortOrder: number
}

export interface ScheduleWithAssignments extends NurserySchedule {
  assignments: NurseryAssignment[]
  services: ScheduleService[]
  doubleBookings: DoubleBooking[]
  overlap: ScheduleOverlapInfo | null
}

// ── Workers ──────────────────────────────────────────────────────────

export function fetchNurseryWorkers(): Promise<NurseryWorker[]> {
  return viaServerFn<NurseryWorker[]>(
    () => getNurseryWorkers(),
    () => request('/nursery/workers'),
  )
}

export function createNurseryWorker(data: {
  personId: number
  name?: string | null
  maxPerMonth?: number
  allowMultiplePerDay?: boolean
  services?: {serviceTimeId: number; maxPerMonth?: number | null}[]
}): Promise<NurseryWorker> {
  return viaServerFn<NurseryWorker>(
    () => createNurseryWorkerFn({data}),
    () => request('/nursery/workers', {method: 'POST', body: JSON.stringify(data)}),
  )
}

export function updateNurseryWorker(
  id: number,
  data: Partial<{
    personId: number
    name: string | null
    maxPerMonth: number
    allowMultiplePerDay: boolean
    isActive: boolean
  }>,
): Promise<NurseryWorker> {
  return viaServerFn<NurseryWorker>(
    () => updateNurseryWorkerFn({data: {id, body: data}}),
    () => request(`/nursery/workers/${id}`, {method: 'PUT', body: JSON.stringify(data)}),
  )
}

export function deleteNurseryWorker(id: number): Promise<{success: boolean}> {
  return viaServerFn<{success: boolean}>(
    () => deleteNurseryWorkerFn({data: {id}}),
    () => request(`/nursery/workers/${id}`, {method: 'DELETE'}),
  )
}

// The route answers the worker row and its services without displayName, as it always has; the
// return type is what callers were given before.
export function updateWorkerServices(
  id: number,
  services: {serviceTimeId: number; maxPerMonth: number | null}[],
): Promise<NurseryWorker> {
  return viaServerFn<NurseryWorker>(
    () => updateWorkerServicesFn({data: {id, body: {services}}}) as Promise<NurseryWorker>,
    () => request(`/nursery/workers/${id}/services`, {method: 'PUT', body: JSON.stringify({services})}),
  )
}

// ── Service Config ───────────────────────────────────────────────────

export function fetchServiceConfig(): Promise<ServiceConfig[]> {
  return viaServerFn<ServiceConfig[]>(
    () => getNurseryServiceConfig(),
    () => request('/nursery/service-config'),
  )
}

// The route answers the nursery_service_config row (serviceTimeId, workerCount), not the joined
// ServiceConfig; the return type is what callers were given before.
export function updateServiceConfig(serviceTimeId: number, workerCount: number): Promise<ServiceConfig> {
  return viaServerFn<ServiceConfig>(
    () => updateServiceConfigFn({data: {id: serviceTimeId, body: {workerCount}}}) as Promise<ServiceConfig>,
    () => request(`/nursery/service-config/${serviceTimeId}`, {method: 'PUT', body: JSON.stringify({workerCount})}),
  )
}

// ── Schedules ────────────────────────────────────────────────────────
// The server's schedule rows have nullable month/year (the table holds every schedule type); nursery
// schedules always set them, which is how the client types read them.

export function fetchNurserySchedules(): Promise<NurserySchedule[]> {
  return viaServerFn<NurserySchedule[]>(
    () => getNurserySchedules() as Promise<NurserySchedule[]>,
    () => request('/nursery/schedules'),
  )
}

export function generateNurserySchedule(month: number, year: number): Promise<ScheduleWithAssignments> {
  return viaServerFn<ScheduleWithAssignments>(
    () => generateNurseryScheduleFn({data: {month, year}}) as Promise<ScheduleWithAssignments>,
    () => request('/nursery/schedules/generate', {method: 'POST', body: JSON.stringify({month, year})}),
  )
}

export function fetchNurserySchedule(id: number): Promise<ScheduleWithAssignments> {
  return viaServerFn<ScheduleWithAssignments>(
    () => getNurseryScheduleFn({data: {id}}) as Promise<ScheduleWithAssignments>,
    () => request(`/nursery/schedules/${id}`),
  )
}

export function updateScheduleStatus(id: number, status: 'draft' | 'final'): Promise<NurserySchedule> {
  return viaServerFn<NurserySchedule>(
    () => updateNurseryScheduleStatusFn({data: {id, body: {status}}}) as Promise<NurserySchedule>,
    () => request(`/nursery/schedules/${id}/status`, {method: 'PUT', body: JSON.stringify({status})}),
  )
}

export function deleteNurserySchedule(id: number): Promise<{success: boolean}> {
  return viaServerFn<{success: boolean}>(
    () => deleteNurseryScheduleFn({data: {id}}),
    () => request(`/nursery/schedules/${id}`, {method: 'DELETE'}),
  )
}

// The route answers the assignment row with workerName, without the carryover fields; the return
// type is what callers were given before.
export function updateAssignment(id: number, workerId: number | null): Promise<NurseryAssignment> {
  return viaServerFn<NurseryAssignment>(
    () => updateNurseryAssignmentFn({data: {id, body: {workerId}}}) as Promise<NurseryAssignment>,
    () => request(`/nursery/schedules/assignments/${id}`, {method: 'PATCH', body: JSON.stringify({workerId})}),
  )
}

// Nursery-specific settings (logo + footer + title prefix) consolidated
// into the shared /schedules/* settings endpoints. See ADR 0006. Old
// fetchNurserySettings / updateNurserySetting / uploadNurseryLogo removed;
// callers use schedules-api.ts.

// ── Send Schedule as Image ───────────────────────────────────────────

export interface SendImageResult {
  id: number
  name: string
  success: boolean
  error?: string
}

export function sendScheduleImage(params: {
  imageData: string
  recipientIds: number[]
  caption?: string
}): Promise<{results: SendImageResult[]}> {
  return viaServerFn<{results: SendImageResult[]}>(
    () => sendNurseryScheduleImageFn({data: params}),
    () => request('/nursery/send-image', {method: 'POST', body: JSON.stringify(params)}),
  )
}
