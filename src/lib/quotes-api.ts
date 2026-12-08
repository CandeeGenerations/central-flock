import {
  aiTagQuoteFn,
  createQuoteFn,
  deleteQuoteFn,
  deleteQuoteSearchFn,
  getQuoteAuthorsFn,
  getQuoteFn,
  getQuoteSearchFn,
  getQuoteSearchesFn,
  getQuotesFn,
  researchQuoteTopicFn,
  runQuoteSearchMusicFn,
  runQuoteSearchQuotesFn,
  updateQuoteFn,
} from '@/lib/server-fns/quotes.functions'

// The query as strings, without empty values: what the query string carried to Express.
function queryParams(params?: object): Record<string, string> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query[key] = String(value)
  }
  return query
}

export interface Quote {
  id: number
  externalId: string
  title: string
  author: string
  capturedBy: string
  capturedAt: string
  dateDisplay: string
  summary: string
  quoteText: string
  tags: string[]
  source: 'n8n' | 'import' | 'manual'
  createdAt: string | null
  updatedAt: string | null
}

export interface QuoteListParams {
  page?: number
  pageSize?: number
  q?: string
  author?: string
  dateFrom?: string
  dateTo?: string
  sort?: string
  dir?: 'asc' | 'desc'
}

export interface QuoteListResponse {
  quotes: Quote[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface QuoteCreateInput {
  title: string
  author?: string
  capturedBy?: string
  dateDisplay?: string
  summary: string
  quoteText: string
  tags?: string[]
}

export interface QuoteUpdateInput {
  title?: string
  author?: string
  capturedBy?: string
  dateDisplay?: string
  summary?: string
  quoteText?: string
  tags?: string[]
}

export function listQuotes(params?: QuoteListParams): Promise<QuoteListResponse> {
  return getQuotesFn({data: queryParams(params)}) as Promise<QuoteListResponse>
}

export function getQuote(id: number): Promise<Quote> {
  return getQuoteFn({data: {id}}) as Promise<Quote>
}

export function listAuthors(): Promise<string[]> {
  return getQuoteAuthorsFn()
}

export function createQuote(input: QuoteCreateInput): Promise<{id: number}> {
  return createQuoteFn({data: input})
}

export function updateQuote(id: number, input: QuoteUpdateInput): Promise<{ok: boolean}> {
  return updateQuoteFn({data: {id, body: input}})
}

export function deleteQuote(id: number): Promise<{ok: boolean}> {
  return deleteQuoteFn({data: {id}})
}

export function aiTagQuote(quoteText: string): Promise<{summary: string; tags: string[]}> {
  return aiTagQuoteFn({data: {quoteText}})
}

// Music (song lyric) results — self-contained (ADR 0010)
export interface MusicResult {
  book: 'burgundy' | 'silver'
  number: number
  title: string
  author: string | null
  relevantLyrics: string
  note: string
  relevance: 'high' | 'medium' | 'low'
  source: 'web' | 'corpus'
  verified: boolean
  sourceUrl?: string
}

// Research
export interface ResearchResult {
  searchId: number
  synthesis: string | null
  candidateCount: number
  durationMs: number
  results: Array<{
    quoteId: number
    note: string
    relevance: 'high' | 'medium' | 'low'
    quote: Quote
  }>
}

export function runResearch(
  topic: string,
  opts?: {includeQuotes?: boolean; includeMusic?: boolean},
): Promise<ResearchResult> {
  return researchQuoteTopicFn({data: {topic, ...opts}}) as Promise<ResearchResult>
}

export function runMusicSearch(searchId: number): Promise<{musicResults: MusicResult[]}> {
  return runQuoteSearchMusicFn({data: {id: searchId}})
}

export function runQuotesForSearch(
  searchId: number,
): Promise<{synthesis: string; results: ResearchResult['results']; candidateCount: number; durationMs: number}> {
  return runQuoteSearchQuotesFn({data: {id: searchId}}) as Promise<{
    synthesis: string
    results: ResearchResult['results']
    candidateCount: number
    durationMs: number
  }>
}

// Search history
export interface QuoteSearch {
  id: number
  topic: string
  createdAt: string
  model: string | null
  resultCount: number
  hasQuotes: boolean
  hasMusic: boolean
}

export interface QuoteSearchListResponse {
  searches: QuoteSearch[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface QuoteSearchDetail {
  id: number
  topic: string
  synthesis: string | null
  model: string | null
  createdAt: string | null
  results: Array<{
    quoteId: number
    note: string
    relevance: string
    quote: Quote | null
  }>
  musicResults: MusicResult[] | null
}

export function listSearches(params?: {
  page?: number
  pageSize?: number
  q?: string
}): Promise<QuoteSearchListResponse> {
  return getQuoteSearchesFn({data: queryParams(params)})
}

export function getSearch(id: number): Promise<QuoteSearchDetail> {
  return getQuoteSearchFn({data: {id}}) as Promise<QuoteSearchDetail>
}

export function deleteSearch(id: number): Promise<{ok: boolean}> {
  return deleteQuoteSearchFn({data: {id}})
}
