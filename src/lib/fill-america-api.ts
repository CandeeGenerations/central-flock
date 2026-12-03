import {viaServerFn} from '@/lib/server-fn'
import {
  changeRosterHouseholdFn,
  createCampaignFn,
  createHouseholdFn,
  deleteCampaignFn,
  deleteHouseholdFn,
  getCampaignFn,
  getCampaignsFn,
  getFaSeriesFn,
  getFaSummaryFn,
  getHouseholdsFn,
  getLeaderboardFn,
  removeRosterEntryFn,
  reorderHouseholdsFn,
  saveDoorHangersFn,
  saveRosterEntryFn,
  saveTractsFn,
  updateCampaignFn,
  updateHouseholdFn,
} from '@/lib/server-fns/fill-america.functions'

import type {Season} from './fill-america-core'

// Fill America's API. Under TanStack Start each call is a server function
// (src/lib/server-fns/fill-america.functions.ts); the legacy build calls /api/fill-america. A query goes
// to the server function as the same string pairs its query string carried, so both read it alike.

const BASE_URL = '/api/fill-america'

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

export interface Household {
  id: number
  name: string
  active: boolean
  sortOrder: number
  campaignCount: number
  totalTracts: number
}

export interface CampaignSummary {
  id: number
  title: string
  startDate: string
  endDate: string
  season: Season
  /** Target for Door Hangers — what the church calls packets. Not the roster sum. */
  doorHangerGoal: number | null
  weekCount: number
  householdCount: number
  /** Derived, never stored. See ADR 0032. */
  uniqueParticipants: number
  tracts: number
  doorHangers: number
  /** Every Roster Entry's goal added up — a tract target, a different unit. */
  rosterGoal: number
}

export interface CampaignWeek {
  id: number
  weekNo: number
  weekDate: string
  /** The only typed number on a week. */
  doorHangers: number | null
  tracts: number
  uniqueParticipants: number
}

export interface RosterEntry {
  id: number
  householdId: number
  householdName: string
  householdActive: boolean
  size: number
  goal: number | null
  sortOrder: number
  /** One per week, in week order. null means nothing was reported. */
  tracts: (number | null)[]
  total: number
}

export interface CampaignDetail {
  campaign: {
    id: number
    title: string
    startDate: string
    endDate: string
    season: Season
    doorHangerGoal: number | null
  }
  weeks: CampaignWeek[]
  roster: RosterEntry[]
  totals: {uniqueParticipants: number; tracts: number; doorHangers: number; rosterGoal: number}
}

// --- Households ---
export const fetchHouseholds = (includeInactive = false) =>
  viaServerFn<Household[]>(
    () => getHouseholdsFn({data: includeInactive ? {includeInactive: '1'} : {}}),
    () => request<Household[]>(`/households${includeInactive ? '?includeInactive=1' : ''}`),
  )

// The create and update answers are the household row, without the list's counts, as
// /api/fill-america always sent them; the client type has long claimed a whole Household.
export const createHousehold = (name: string) =>
  viaServerFn<Household>(
    () => createHouseholdFn({data: {name}}) as unknown as Promise<Household>,
    () => request<Household>('/households', {method: 'POST', body: JSON.stringify({name})}),
  )

export const updateHousehold = (id: number, data: Partial<{name: string; active: boolean; sortOrder: number}>) =>
  viaServerFn<Household>(
    () => updateHouseholdFn({data: {id, body: data}}) as unknown as Promise<Household>,
    () => request<Household>(`/households/${id}`, {method: 'PATCH', body: JSON.stringify(data)}),
  )

export const deleteHousehold = (id: number) =>
  viaServerFn<{ok: true}>(
    () => deleteHouseholdFn({data: {id}}),
    () => request<{ok: true}>(`/households/${id}`, {method: 'DELETE'}),
  )

export const reorderHouseholds = (ids: number[]) =>
  viaServerFn<{ok: true}>(
    () => reorderHouseholdsFn({data: {ids}}),
    () => request<{ok: true}>('/households/reorder', {method: 'POST', body: JSON.stringify({ids})}),
  )

// --- Campaigns ---
export const fetchCampaigns = () =>
  viaServerFn<CampaignSummary[]>(
    () => getCampaignsFn(),
    () => request<CampaignSummary[]>('/campaigns'),
  )

export const fetchCampaign = (id: number | string) =>
  viaServerFn<CampaignDetail>(
    () => getCampaignFn({data: {id}}),
    () => request<CampaignDetail>(`/campaigns/${id}`),
  )

// The create and update answers are the campaign row, without the summary's derived totals, as
// /api/fill-america always sent them.
export const createCampaign = (data: {
  startDate: string
  endDate: string
  season?: Season
  title?: string
  doorHangerGoal?: number | null
}) =>
  viaServerFn<CampaignSummary>(
    () => createCampaignFn({data}) as unknown as Promise<CampaignSummary>,
    () => request<CampaignSummary>('/campaigns', {method: 'POST', body: JSON.stringify(data)}),
  )

export const updateCampaign = (
  id: number,
  data: Partial<{startDate: string; endDate: string; season: Season; title: string; doorHangerGoal: number | null}>,
) =>
  viaServerFn<CampaignSummary>(
    () => updateCampaignFn({data: {id, body: data}}) as unknown as Promise<CampaignSummary>,
    () => request<CampaignSummary>(`/campaigns/${id}`, {method: 'PATCH', body: JSON.stringify(data)}),
  )

export const deleteCampaign = (id: number) =>
  viaServerFn<{ok: true}>(
    () => deleteCampaignFn({data: {id}}),
    () => request<{ok: true}>(`/campaigns/${id}`, {method: 'DELETE'}),
  )

// --- Grid writes ---
// The answers are the written rows (a week, a roster entry), not the read shapes the types name, as
// /api/fill-america always sent them; callers only refetch the campaign.
export const saveDoorHangers = (campaignId: number, weekNo: number, doorHangers: number | null) =>
  viaServerFn<CampaignWeek>(
    () => saveDoorHangersFn({data: {id: campaignId, weekNo, body: {doorHangers}}}) as unknown as Promise<CampaignWeek>,
    () =>
      request<CampaignWeek>(`/campaigns/${campaignId}/weeks/${weekNo}`, {
        method: 'PUT',
        body: JSON.stringify({doorHangers}),
      }),
  )

export const saveRosterEntry = (campaignId: number, householdId: number, data: {size: number; goal: number | null}) =>
  viaServerFn<RosterEntry>(
    () => saveRosterEntryFn({data: {id: campaignId, householdId, body: data}}) as unknown as Promise<RosterEntry>,
    () =>
      request<RosterEntry>(`/campaigns/${campaignId}/roster/${householdId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )

/** Repoint a roster row at another household, keeping its size, goal and tracts. */
export const changeRosterHousehold = (campaignId: number, fromHouseholdId: number, householdId: number) =>
  viaServerFn<RosterEntry>(
    () =>
      changeRosterHouseholdFn({
        data: {id: campaignId, householdId: fromHouseholdId, body: {householdId}},
      }) as unknown as Promise<RosterEntry>,
    () =>
      request<RosterEntry>(`/campaigns/${campaignId}/roster/${fromHouseholdId}/household`, {
        method: 'PUT',
        body: JSON.stringify({householdId}),
      }),
  )

export const removeRosterEntry = (campaignId: number, householdId: number) =>
  viaServerFn<{ok: true}>(
    () => removeRosterEntryFn({data: {id: campaignId, householdId}}),
    () => request<{ok: true}>(`/campaigns/${campaignId}/roster/${householdId}`, {method: 'DELETE'}),
  )

export const saveTracts = (campaignId: number, householdId: number, weekNo: number, tracts: number | null) =>
  viaServerFn<unknown>(
    () => saveTractsFn({data: {id: campaignId, body: {householdId, weekNo, tracts}}}),
    () =>
      request<unknown>(`/campaigns/${campaignId}/tracts`, {
        method: 'PUT',
        body: JSON.stringify({householdId, weekNo, tracts}),
      }),
  )

// --- Dashboard ---

export type FaMetric = 'tracts' | 'doorHangers' | 'uniqueParticipants'

export const FA_METRIC_LABELS: Record<FaMetric, string> = {
  tracts: 'Tracts',
  doorHangers: 'Door Hangers',
  uniqueParticipants: 'Unique Participants',
}

export interface SeriesPoint {
  campaignId: number
  title: string
  startDate: string
  season: Season
  /** null where the metric is not meaningful for the current filter. */
  value: number | null
}

export interface FaSeries {
  metric: FaMetric
  householdId: string
  season: string
  points: SeriesPoint[]
}

export interface FaAgg {
  /** null where the metric is not meaningful for the current filter. */
  total: number | null
  /** Campaigns that actually recorded something, so a fresh one drags nothing down. */
  campaigns: number
  avg: number
}

export interface FaSummary {
  householdId: string
  year: number
  latest: {campaignId: number; title: string; startDate: string; season: Season} | null
  metrics: Record<FaMetric, {latest: number | null; year: FaAgg; allTime: FaAgg}>
}

/** Retired households are left off both boards; see the route's comment. */
export interface HouseholdBoardRow {
  householdId: number
  householdName: string
  tracts: number
  campaigns: number
  avg: number
}

export interface EffortBoardRow {
  householdId: number
  householdName: string
  campaignId: number
  campaignTitle: string
  startDate: string
  season: Season
  tracts: number
}

interface DashboardFilter {
  householdId?: string
  season?: string
  from?: string
  to?: string
}

/** The filter's set values as string pairs, as `query()` puts them in the query string. */
function queryPairs(parts: object): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(parts)) if (v !== undefined && v !== '') out[k] = String(v)
  return out
}

function query(parts: object): string {
  const s = new URLSearchParams(queryPairs(parts)).toString()
  return s ? `?${s}` : ''
}

export const fetchFaSeries = (f: DashboardFilter & {metric: FaMetric}) =>
  viaServerFn<FaSeries>(
    () => getFaSeriesFn({data: queryPairs(f)}) as Promise<FaSeries>,
    () => request<FaSeries>(`/series${query(f)}`),
  )

export const fetchFaSummary = (householdId: string) =>
  viaServerFn<FaSummary>(
    () => getFaSummaryFn({data: queryPairs({householdId})}) as Promise<FaSummary>,
    () => request<FaSummary>(`/summary${query({householdId})}`),
  )

export const fetchHouseholdBoard = (f: DashboardFilter & {limit?: number}) =>
  viaServerFn<{scope: 'household'; rows: HouseholdBoardRow[]}>(
    () =>
      getLeaderboardFn({data: queryPairs({...f, scope: 'household'})}) as Promise<{
        scope: 'household'
        rows: HouseholdBoardRow[]
      }>,
    () => request<{scope: 'household'; rows: HouseholdBoardRow[]}>(`/leaderboard${query({...f, scope: 'household'})}`),
  )

export const fetchEffortBoard = (f: DashboardFilter & {limit?: number}) =>
  viaServerFn<{scope: 'effort'; rows: EffortBoardRow[]}>(
    () =>
      getLeaderboardFn({data: queryPairs({...f, scope: 'effort'})}) as Promise<{
        scope: 'effort'
        rows: EffortBoardRow[]
      }>,
    () => request<{scope: 'effort'; rows: EffortBoardRow[]}>(`/leaderboard${query({...f, scope: 'effort'})}`),
  )
