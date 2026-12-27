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
  getNonReportersFn,
  removeRosterEntryFn,
  reorderHouseholdsFn,
  saveDoorHangersFn,
  saveRosterEntryFn,
  saveTractsFn,
  sendNonReporterReminderFn,
  setHouseholdContactsFn,
  updateCampaignFn,
  updateHouseholdFn,
} from '@/lib/server-fns/fill-america.functions'

import type {Season} from './fill-america-core'

// Fill America's API. Each call is a server function (src/lib/server-fns/fill-america.functions.ts).
// A query goes to the server function as the same string pairs its query string carried.

export interface Household {
  id: number
  name: string
  active: boolean
  sortOrder: number
  campaignCount: number
  totalTracts: number
  /** The people who get the household's texts. Says nothing about Size. */
  contacts: {id: number; name: string}[]
}

export interface NonReporter {
  householdId: number
  householdName: string
  contacts: {
    personId: number
    name: string
    phoneDisplay: string | null
    status: 'active' | 'inactive' | 'do_not_contact'
  }[]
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
  getHouseholdsFn({data: includeInactive ? {includeInactive: '1'} : {}})

// The create and update answers are the household row, without the list's counts, as
// /api/fill-america always sent them; the client type has long claimed a whole Household.
export const createHousehold = (name: string) => createHouseholdFn({data: {name}}) as unknown as Promise<Household>

export const updateHousehold = (id: number, data: Partial<{name: string; active: boolean; sortOrder: number}>) =>
  updateHouseholdFn({data: {id, body: data}}) as unknown as Promise<Household>

export const deleteHousehold = (id: number) => deleteHouseholdFn({data: {id}})

export const setHouseholdContacts = (id: number, personIds: number[]) =>
  setHouseholdContactsFn({data: {id, body: {personIds}}})

export const reorderHouseholds = (ids: number[]) => reorderHouseholdsFn({data: {ids}})

// --- Campaigns ---
export const fetchCampaigns = () => getCampaignsFn()

export const fetchCampaign = (id: number | string) => getCampaignFn({data: {id}})

// The create and update answers are the campaign row, without the summary's derived totals, as
// /api/fill-america always sent them.
export const createCampaign = (data: {
  startDate: string
  endDate: string
  season?: Season
  title?: string
  doorHangerGoal?: number | null
}) => createCampaignFn({data}) as unknown as Promise<CampaignSummary>

export const updateCampaign = (
  id: number,
  data: Partial<{startDate: string; endDate: string; season: Season; title: string; doorHangerGoal: number | null}>,
) => updateCampaignFn({data: {id, body: data}}) as unknown as Promise<CampaignSummary>

export const deleteCampaign = (id: number) => deleteCampaignFn({data: {id}})

// --- Grid writes ---
// The answers are the written rows (a week, a roster entry), not the read shapes the types name, as
// /api/fill-america always sent them; callers only refetch the campaign.
export const saveDoorHangers = (campaignId: number, weekNo: number, doorHangers: number | null) =>
  saveDoorHangersFn({data: {id: campaignId, weekNo, body: {doorHangers}}}) as unknown as Promise<CampaignWeek>

export const saveRosterEntry = (campaignId: number, householdId: number, data: {size: number; goal: number | null}) =>
  saveRosterEntryFn({data: {id: campaignId, householdId, body: data}}) as unknown as Promise<RosterEntry>

/** Repoint a roster row at another household, keeping its size, goal and tracts. */
export const changeRosterHousehold = (campaignId: number, fromHouseholdId: number, householdId: number) =>
  changeRosterHouseholdFn({
    data: {id: campaignId, householdId: fromHouseholdId, body: {householdId}},
  }) as unknown as Promise<RosterEntry>

export const removeRosterEntry = (campaignId: number, householdId: number) =>
  removeRosterEntryFn({data: {id: campaignId, householdId}})

export const saveTracts = (campaignId: number, householdId: number, weekNo: number, tracts: number | null) =>
  saveTractsFn({data: {id: campaignId, body: {householdId, weekNo, tracts}}})

// --- Dashboard ---

// --- Non-reporter texts ---
/** The households on the roster with a blank cell for this week, each with its contacts. */
export const fetchNonReporters = (campaignId: number, weekNo: number) =>
  getNonReportersFn({data: {id: campaignId, weekNo}}) as Promise<{weekId: number; households: NonReporter[]}>

/** Texts those contacts now, or at `scheduledAt` (ISO); a scheduled one skips whoever reports first. */
export const sendNonReporterReminder = (
  campaignId: number,
  data: {weekNo: number; content: string; scheduledAt?: string; excludeIds?: number[]},
) => sendNonReporterReminderFn({data: {id: campaignId, body: data}})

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

export const fetchFaSeries = (f: DashboardFilter & {metric: FaMetric}) =>
  getFaSeriesFn({data: queryPairs(f)}) as Promise<FaSeries>

export const fetchFaSummary = (householdId: string) =>
  getFaSummaryFn({data: queryPairs({householdId})}) as Promise<FaSummary>

export const fetchHouseholdBoard = (f: DashboardFilter & {limit?: number}) =>
  getLeaderboardFn({data: queryPairs({...f, scope: 'household'})}) as Promise<{
    scope: 'household'
    rows: HouseholdBoardRow[]
  }>

export const fetchEffortBoard = (f: DashboardFilter & {limit?: number}) =>
  getLeaderboardFn({data: queryPairs({...f, scope: 'effort'})}) as Promise<{
    scope: 'effort'
    rows: EffortBoardRow[]
  }>
