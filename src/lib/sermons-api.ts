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

// The query as strings, without empty values: what the query string carried to Express.
function queryParams(params?: object): Record<string, string> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query[key] = String(value)
  }
  return query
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
  return getSermonsFn({data: queryParams(params)})
}

export function listSermonSeries() {
  return getSermonSeriesFn()
}

export function getSermon(id: number) {
  return getSermonFn({data: {id}}) as Promise<SermonDetail>
}

export function createSermon(data: {
  serviceTimeId: number
  sermonDate: string
  speakerPersonId: number
  title?: string
  series?: string
  transcript: string
}) {
  return createSermonFn({data})
}

export function updateSermon(
  id: number,
  data: {serviceTimeId?: number; sermonDate?: string; speakerPersonId?: number; title?: string; series?: string},
) {
  return updateSermonFn({data: {id, body: data}})
}

export function replaceTranscript(id: number, transcript: string) {
  return replaceSermonTranscriptFn({data: {id, body: {transcript}}})
}

export function regenerateSermon(id: number) {
  return regenerateSermonFn({data: {id}})
}

/** Post a test sermon-ready alert through the Mattermost alert webhook; fails with what went wrong. */
export function sendTestSermonAlert() {
  return sendTestSermonAlertFn()
}

export function deleteSermon(id: number) {
  return deleteSermonFn({data: {id}})
}

export function getQuoteContext(sermonId: number, quoteId: number) {
  return getSermonQuoteContextFn({data: {id: sermonId, quoteId}})
}

export function updateSocialQuote(
  sermonId: number,
  quoteId: number,
  data: {editedText?: string | null; used?: boolean; favorite?: boolean},
) {
  return updateSermonQuoteFn({data: {id: sermonId, quoteId, body: data}})
}

export function promoteSocialQuote(sermonId: number, quoteId: number) {
  return promoteSermonQuoteFn({data: {id: sermonId, quoteId}})
}

export function updateReflection(
  sermonId: number,
  reflectionId: number,
  data: {editedBody?: string | null; used?: boolean; favorite?: boolean},
) {
  return updateSermonReflectionFn({data: {id: sermonId, reflectionId, body: data}})
}
