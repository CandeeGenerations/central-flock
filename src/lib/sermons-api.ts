import {viaServerFn} from '@/lib/server-fn'
import {
  createSermonFn,
  deleteSermonFn,
  getSermonFn,
  getSermonQuoteContextFn,
  getSermonSeriesFn,
  getSermonsFn,
  promoteSermonQuoteFn,
  regenerateSermonFn,
  replaceSermonTranscriptFn,
  sendTestSermonAlertFn,
  updateSermonFn,
  updateSermonQuoteFn,
  updateSermonReflectionFn,
} from '@/lib/server-fns/sermons.functions'

const BASE_URL = '/api'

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
    throw new Error((body as {error?: string}).error || `Request failed: ${res.status}`)
  }
  return res.json() as Promise<T>
}

// The query as strings, without empty values: what the query string carried to Express.
function queryParams(params?: object): Record<string, string> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query[key] = String(value)
  }
  return query
}

function buildQueryString(params?: object): string {
  const qs = new URLSearchParams(queryParams(params)).toString()
  return qs ? `?${qs}` : ''
}

export type RankTier = 'high' | 'medium' | 'low'

export interface SermonListItem {
  id: number
  sermonDate: string
  title: string | null
  series: string | null
  bigIdea: string | null
  generatedAt: string | null
  serviceTimeName: string
  speaker: string
  quoteCount: number
  reflectionCount: number
}

export interface SocialQuote {
  id: number
  sermonId: number
  verbatimText: string
  cleanedText: string
  polishedText: string
  startOffset: number | null
  endOffset: number | null
  rankTier: RankTier
  rankOrder: number
  rankNote: string | null
  sensitive: boolean
  sensitiveReason: string | null
  editedText: string | null
  favorite: boolean
  used: boolean
  promotedQuoteId: number | null
}

export interface Reflection {
  id: number
  sermonId: number
  body: string
  rankTier: RankTier
  rankOrder: number
  rankNote: string | null
  sensitive: boolean
  sensitiveReason: string | null
  editedBody: string | null
  favorite: boolean
  used: boolean
}

export interface SermonScripture {
  id: number
  sermonId: number
  reference: string
  book: string
  chapter: number | null
  sortOrder: number
}

export interface SermonDetail {
  id: number
  serviceTimeId: number
  serviceTimeName: string
  sermonDate: string
  speakerPersonId: number
  speaker: string
  title: string | null
  series: string | null
  bigIdea: string | null
  transcript: string
  generatedAt: string | null
  generationModel: string | null
  generationDurationMs: number | null
  createdAt: string | null
  quotes: SocialQuote[]
  reflections: Reflection[]
  scriptures: SermonScripture[]
}

export interface QuoteContext {
  available: boolean
  before: string
  quote: string
  after: string
}

export function listSermons(params?: {q?: string; series?: string; page?: number; pageSize?: number}) {
  return viaServerFn<{data: SermonListItem[]; total: number; page: number; pageSize: number}>(
    () => getSermonsFn({data: queryParams(params)}),
    () => request(`/sermons${buildQueryString(params)}`),
  )
}

export function listSermonSeries() {
  return viaServerFn<string[]>(
    () => getSermonSeriesFn(),
    () => request('/sermons/series'),
  )
}

export function getSermon(id: number) {
  return viaServerFn<SermonDetail>(
    () => getSermonFn({data: {id}}) as Promise<SermonDetail>,
    () => request(`/sermons/${id}`),
  )
}

export function createSermon(data: {
  serviceTimeId: number
  sermonDate: string
  speakerPersonId: number
  title?: string
  series?: string
  transcript: string
}) {
  return viaServerFn<{id: number; skippedQuotes: number}>(
    () => createSermonFn({data}),
    () => request('/sermons', {method: 'POST', body: JSON.stringify(data)}),
  )
}

export function updateSermon(
  id: number,
  data: {serviceTimeId?: number; sermonDate?: string; speakerPersonId?: number; title?: string; series?: string},
) {
  return viaServerFn<{success: boolean}>(
    () => updateSermonFn({data: {id, body: data}}),
    () => request(`/sermons/${id}`, {method: 'PATCH', body: JSON.stringify(data)}),
  )
}

export function replaceTranscript(id: number, transcript: string) {
  return viaServerFn<{success: boolean; skippedQuotes: number}>(
    () => replaceSermonTranscriptFn({data: {id, body: {transcript}}}),
    () =>
      request(`/sermons/${id}/transcript`, {
        method: 'POST',
        body: JSON.stringify({transcript}),
      }),
  )
}

export function regenerateSermon(id: number) {
  return viaServerFn<{success: boolean; skippedQuotes: number}>(
    () => regenerateSermonFn({data: {id}}),
    () => request(`/sermons/${id}/regenerate`, {method: 'POST'}),
  )
}

/** Post a test sermon-ready alert through the Mattermost alert webhook; fails with what went wrong. */
export function sendTestSermonAlert() {
  return viaServerFn<{success: boolean}>(
    () => sendTestSermonAlertFn(),
    () => request('/sermons/test-alert', {method: 'POST'}),
  )
}

export function deleteSermon(id: number) {
  return viaServerFn<{success: boolean}>(
    () => deleteSermonFn({data: {id}}),
    () => request(`/sermons/${id}`, {method: 'DELETE'}),
  )
}

export function getQuoteContext(sermonId: number, quoteId: number) {
  return viaServerFn<QuoteContext>(
    () => getSermonQuoteContextFn({data: {id: sermonId, quoteId}}),
    () => request(`/sermons/${sermonId}/quotes/${quoteId}/context`),
  )
}

export function updateSocialQuote(
  sermonId: number,
  quoteId: number,
  data: {editedText?: string | null; used?: boolean; favorite?: boolean},
) {
  return viaServerFn<{success: boolean}>(
    () => updateSermonQuoteFn({data: {id: sermonId, quoteId, body: data}}),
    () =>
      request(`/sermons/${sermonId}/quotes/${quoteId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  )
}

export function promoteSocialQuote(sermonId: number, quoteId: number) {
  return viaServerFn<{quoteId: number}>(
    () => promoteSermonQuoteFn({data: {id: sermonId, quoteId}}),
    () => request(`/sermons/${sermonId}/quotes/${quoteId}/promote`, {method: 'POST'}),
  )
}

export function updateReflection(
  sermonId: number,
  reflectionId: number,
  data: {editedBody?: string | null; used?: boolean; favorite?: boolean},
) {
  return viaServerFn<{success: boolean}>(
    () => updateSermonReflectionFn({data: {id: sermonId, reflectionId, body: data}}),
    () =>
      request(`/sermons/${sermonId}/reflections/${reflectionId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  )
}
