import {
  createSundaySchoolRollFn,
  deleteSundaySchoolRollFn,
  getSundaySchoolRollFn,
  getSundaySchoolRolls,
  saveRollSheetsFn,
  updateSundaySchoolRollFn,
} from '@/lib/server-fns/sunday-school-rolls.functions'

// Each call is a server function (src/lib/server-fns/sunday-school-rolls.functions.ts). Names,
// signatures and return types are as before, so the queryOptions factories in
// src/lib/queries/sunday-school.ts and their callers don't change.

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

export const fetchSundaySchoolRolls = () => getSundaySchoolRolls()

export const fetchSundaySchoolRoll = (id: number) => getSundaySchoolRollFn({data: {id}})

// Created without sheet or scholar counts, as the route always answered; callers read the id.
export const createSundaySchoolRoll = (body: {year: number; quarter: number}) =>
  createSundaySchoolRollFn({data: body}) as Promise<SundaySchoolRollSummary>

export const updateSundaySchoolRoll = (id: number, body: {status?: 'draft' | 'final'}) =>
  updateSundaySchoolRollFn({data: {id, body}})

export const deleteSundaySchoolRoll = (id: number) => deleteSundaySchoolRollFn({data: {id}})

export const saveRollSheets = (id: number, sheets: {label: string; scholars: string}[]) =>
  saveRollSheetsFn({data: {id, body: {sheets}}})
