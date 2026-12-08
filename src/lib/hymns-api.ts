import {deleteHymnSearchFn, getHymnSearchFn, getHymnSearchesFn, suggestHymnsFn} from '@/lib/server-fns/hymns.functions'

// The query as strings, without empty values: what the query string carried to Express.
function queryParams(params?: object): Record<string, string> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query[key] = String(value)
  }
  return query
}

export type HymnBook = 'burgundy' | 'silver'
export type HymnalFilter = 'burgundy' | 'silver' | 'both'

export interface HymnPick {
  hymnId: number
  book: HymnBook
  number: number
  title: string
  why: string
  lyricSnippet?: string
}

export interface HymnFlowStep {
  step: number
  slot: 'opening' | 'congregational' | 'special' | 'invitation' | 'other'
  hymnId?: number
  label: string
}

export interface HymnSuggestionSections {
  opening: HymnPick
  congregational: HymnPick[]
  alternate?: HymnPick
  special: HymnPick[]
  invitation: {primary: HymnPick; alternate?: HymnPick}
  flow: HymnFlowStep[]
}

export interface HymnSuggestionInput {
  title: string
  scriptureText: string
  theme: string
  audience: string
  hymnalFilter?: HymnalFilter
}

export interface HymnSuggestionResult {
  searchId: number
  sections: HymnSuggestionSections
  model: string
  candidateCount: number
  durationMs: number
}

export function runHymnSuggestion(input: HymnSuggestionInput): Promise<HymnSuggestionResult> {
  return suggestHymnsFn({data: input})
}

export interface HymnSearchListItem {
  id: number
  title: string
  theme: string
  hymnalFilter: HymnalFilter
  model: string
  durationMs: number
  candidateCount: number
  createdAt: string
}

export interface HymnSearchListResponse {
  searches: HymnSearchListItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export function listHymnSearches(params?: {
  page?: number
  pageSize?: number
  q?: string
}): Promise<HymnSearchListResponse> {
  return getHymnSearchesFn({data: queryParams(params)})
}

export interface HymnSearchDetail {
  id: number
  title: string
  scriptureText: string
  theme: string
  audience: string
  hymnalFilter: HymnalFilter
  sections: HymnSuggestionSections
  model: string
  createdAt: string | null
  candidateCount: number
  durationMs: number
}

export function getHymnSearch(id: number): Promise<HymnSearchDetail> {
  return getHymnSearchFn({data: {id}}) as Promise<HymnSearchDetail>
}

export function deleteHymnSearch(id: number): Promise<{ok: boolean}> {
  return deleteHymnSearchFn({data: {id}})
}
