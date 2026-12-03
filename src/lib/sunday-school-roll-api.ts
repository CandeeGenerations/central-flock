import {viaServerFn} from '@/lib/server-fn'
import {
  createSundaySchoolRollFn,
  deleteSundaySchoolRollFn,
  getSundaySchoolRollFn,
  getSundaySchoolRolls,
  saveRollSheetsFn,
  updateSundaySchoolRollFn,
} from '@/lib/server-fns/sunday-school-rolls.functions'

// Each call goes to its server function under TanStack Start and to /api/schedules/sunday-school-rolls
// (Express) in the legacy build (src/lib/server-fn.ts). Names, signatures and return types are as
// before, so the queryOptions factories in src/lib/queries/sunday-school.ts and their callers don't
// change.

const BASE_URL = '/api/schedules/sunday-school-rolls'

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
  if (res.status === 204) return undefined as T
  return res.json()
}

export interface RollSheet {
  id: number
  rollId: number
  label: string
  // The whole roster as newline-separated text: line index IS row index, so a
  // blank line prints as a deliberate blank row. See ADR 0030.
  scholars: string
  sortOrder: number
}

export interface SundaySchoolRollSummary {
  id: number
  scheduleId: number
  year: number
  quarter: number
  scopeLabel: string
  status: 'draft' | 'final'
  sheetCount: number
  scholarCount: number
  createdAt: string
  updatedAt: string
}

export interface SundaySchoolRoll extends Omit<SundaySchoolRollSummary, 'sheetCount' | 'scholarCount'> {
  sheets: RollSheet[]
}

export const sundaySchoolRollKeys = {
  all: ['sunday-school-rolls'] as const,
  list: ['sunday-school-rolls', 'list'] as const,
  // Numeric, as before; a route param string normalises to the same entry.
  detail: (id: number | string) => ['sunday-school-rolls', 'detail', Number(id)] as const,
}

export const fetchSundaySchoolRolls = () =>
  viaServerFn<SundaySchoolRollSummary[]>(
    () => getSundaySchoolRolls(),
    () => request<SundaySchoolRollSummary[]>('/'),
  )

export const fetchSundaySchoolRoll = (id: number) =>
  viaServerFn<SundaySchoolRoll>(
    () => getSundaySchoolRollFn({data: {id}}),
    () => request<SundaySchoolRoll>(`/${id}`),
  )

// Created without sheet or scholar counts, as the route always answered; callers read the id.
export const createSundaySchoolRoll = (body: {year: number; quarter: number}) =>
  viaServerFn<SundaySchoolRollSummary>(
    () => createSundaySchoolRollFn({data: body}) as Promise<SundaySchoolRollSummary>,
    () => request<SundaySchoolRollSummary>('/', {method: 'POST', body: JSON.stringify(body)}),
  )

export const updateSundaySchoolRoll = (id: number, body: {status?: 'draft' | 'final'}) =>
  viaServerFn<{ok: true}>(
    () => updateSundaySchoolRollFn({data: {id, body}}),
    () => request<{ok: true}>(`/${id}`, {method: 'PATCH', body: JSON.stringify(body)}),
  )

export const deleteSundaySchoolRoll = (id: number) =>
  viaServerFn<void>(
    () => deleteSundaySchoolRollFn({data: {id}}),
    () => request<void>(`/${id}`, {method: 'DELETE'}),
  )

export const saveRollSheets = (id: number, sheets: {label: string; scholars: string}[]) =>
  viaServerFn<RollSheet[]>(
    () => saveRollSheetsFn({data: {id, body: {sheets}}}),
    () => request<RollSheet[]>(`/${id}/sheets`, {method: 'PUT', body: JSON.stringify({sheets})}),
  )
