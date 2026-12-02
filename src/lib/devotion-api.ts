import {viaServerFn} from '@/lib/server-fn'
import {
  analyzeBibleVersesFn,
  assignPoolPassageFn,
  checkExistingNumbersFn,
  clearUnusedPoolPassagesFn,
  createDevotionFn,
  createScanDraftFn,
  deleteDevotionFn,
  deletePoolPassageFn,
  deleteScanDraftFn,
  enrichParsedDevotionsFn,
  fixChainRootFn,
  generatePassageFn,
  generatePoolPassagesFn,
  getChainAuditFn,
  getDevotionAuditFn,
  getDevotionById,
  getDevotionMonthsFn,
  getDevotionStatsFn,
  getDevotionsByNumbersFn,
  getDevotionsPage,
  getDuplicateScripturesFn,
  getNextDevotionNumberFn,
  getPoolFn,
  getScanDraftFn,
  getScanDraftsFn,
  getScriptureLookupFn,
  getScriptureStatsFn,
  getSpeakerStatsFn,
  getSwapCheckFn,
  getTylerPreviousFn,
  importDevotionsXlsxFn,
  importParsedDevotionsFn,
  importPublishingGuideFn,
  insertIntoChainFn,
  parseScanImageFn,
  pullPassagesForScanFn,
  swapDevotionsFn,
  toggleDevotionFieldFn,
  updateChainIgnoresFn,
  updateDevotionFn,
  updatePoolPassageFn,
  updateScanDraftFn,
  validateParsedScanFn,
} from '@/lib/server-fns/devotions.functions'

// Devotions' API. Under TanStack Start each call is a server function
// (src/lib/server-fns/devotions.functions.ts); the legacy build calls /api/devotions.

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
    const text = await res.text().catch(() => '')
    let parsed: {error?: string} | undefined
    try {
      parsed = text ? JSON.parse(text) : undefined
    } catch {
      parsed = undefined
    }
    const contentType = res.headers.get('content-type') ?? ''
    const err = new Error(parsed?.error || `Request failed: ${res.status} ${res.statusText}`) as Error & {
      status?: number
      statusText?: string
      contentType?: string
      body?: unknown
      bodyText?: string
    }
    err.status = res.status
    err.statusText = res.statusText
    err.contentType = contentType
    err.body = parsed
    err.bodyText = text
    throw err
  }
  return res.json()
}

// The values a query string would carry: set ones only, as text, as buildQueryString sends them.
function queryParams(params?: Record<string, string | number | undefined>): Record<string, string> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query[key] = String(value)
  }
  return query
}

function buildQueryString(params?: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams(queryParams(params)).toString()
  return qs ? `?${qs}` : ''
}

// Types
export interface Devotion {
  id: number
  date: string
  number: number
  devotionType: 'original' | 'favorite' | 'guest' | 'revisit'
  subcode: string | null
  guestSpeaker: string | null
  guestNumber: number | null
  referencedDevotions: string | null
  bibleReference: string | null
  songName: string | null
  title: string | null
  talkingPoints: string | null
  youtubeDescription: string | null
  facebookDescription: string | null
  podcastDescription: string | null
  produced: boolean
  rendered: boolean
  youtube: boolean
  facebookInstagram: boolean
  podcast: boolean
  notes: string | null
  flagged: boolean
  chainAuditStatus?: 'ok' | 'issues' | null
  linkedPassageId?: number | null
  createdAt: string
  updatedAt: string
}

export interface DevotionsResponse {
  data: Devotion[]
  total: number
  page: number
  limit: number
}

export interface DevotionStats {
  total: number
  byType: {type: string; count: number}[]
  /** `speaker` is null for a guest devotion with no speaker recorded. */
  bySpeaker: {speaker: string | null; count: number}[]
  completionRates: {
    produced: number
    rendered: number
    youtube: number
    facebookInstagram: number
    podcast: number
    windowStart: string
    windowTotal: number
  }
  byYear: {year: string; count: number}[]
  latestNumber: number
  recentIncomplete: Devotion[]
}

export interface ScriptureStats {
  reference: string
  count: number
}

export interface SpeakerStats {
  speakers: {speaker: string; count: number}[]
  byYear: {speaker: string; year: string; count: number}[]
}

export interface ImportResult {
  inserted: number
  skipped: number
  errors: string[]
  total: number
  warnings: string[]
}

export interface GuideImportResult {
  updated: number
  notFound: number
  total: number
}

// API functions
export function fetchDevotions(params?: {
  search?: string
  dateFrom?: string
  dateTo?: string
  devotionType?: string
  guestSpeaker?: string
  status?: string
  pipelineMissing?: string
  flagged?: string
  chainIssues?: string
  months?: string
  page?: number
  limit?: number
  sort?: string
  sortDir?: string
}) {
  return viaServerFn<DevotionsResponse>(
    () => getDevotionsPage({data: queryParams(params)}),
    () => request<DevotionsResponse>(`/devotions${buildQueryString(params)}`),
  )
}

export function fetchDevotion(id: number) {
  return viaServerFn<Devotion>(
    () => getDevotionById({data: {id}}),
    () => request<Devotion>(`/devotions/${id}`),
  )
}

export function createDevotion(data: Partial<Devotion>) {
  return viaServerFn<Devotion>(
    () => createDevotionFn({data: {...data}}),
    () =>
      request<Devotion>('/devotions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

export interface BibleVerseAnalysis {
  result: string
  videoId: string
  transcriptSegments: number
}

export function analyzeBibleVerses(url: string) {
  return viaServerFn<BibleVerseAnalysis>(
    () => analyzeBibleVersesFn({data: {url}}),
    () =>
      request<BibleVerseAnalysis>('/devotions/bible-verses', {
        method: 'POST',
        body: JSON.stringify({url}),
      }),
  )
}

export function fixChainRoot(id: number) {
  return viaServerFn<{oldChain: number[]; newChain: number[]; resolved: boolean}>(
    () => fixChainRootFn({data: {id}}),
    () =>
      request<{oldChain: number[]; newChain: number[]; resolved: boolean}>(`/devotions/${id}/chain-fix-root`, {
        method: 'POST',
      }),
  )
}

/** Insert devotion numbers into a revisit's chain; earlier revisits in it get them too where they fit. */
export function insertIntoChain(id: number, numbers: number[]) {
  return viaServerFn<{updated: number; currentChain: number[]}>(
    () => insertIntoChainFn({data: {id, numbers}}),
    () =>
      request<{updated: number; currentChain: number[]}>(`/devotions/${id}/chain-insert`, {
        method: 'POST',
        body: JSON.stringify({numbers}),
      }),
  )
}

/** Add and/or remove numbers from a revisit's chain ignores. */
export function updateChainIgnores(id: number, body: {add?: number[]; remove?: number[]}) {
  return viaServerFn<{ignored: number[]}>(
    () => updateChainIgnoresFn({data: {id, ...body}}),
    () =>
      request<{ignored: number[]}>(`/devotions/${id}/chain-ignore`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  )
}

export function updateDevotion(id: number, data: Partial<Devotion>) {
  return viaServerFn<Devotion>(
    () => updateDevotionFn({data: {id, data: {...data}}}),
    () =>
      request<Devotion>(`/devotions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function deleteDevotion(id: number) {
  return viaServerFn<{success: boolean}>(
    () => deleteDevotionFn({data: {id}}),
    () => request<{success: boolean}>(`/devotions/${id}`, {method: 'DELETE'}),
  )
}

// Swap content (box model) between two devotions; number+date stay, passages follow content.
export function swapDevotions(id: number, targetId: number) {
  return viaServerFn<{a: Devotion; b: Devotion}>(
    () => swapDevotionsFn({data: {id, targetId}}),
    () =>
      request<{a: Devotion; b: Devotion}>(`/devotions/${id}/swap`, {
        method: 'POST',
        body: JSON.stringify({targetId}),
      }),
  )
}

export interface SwapCheck {
  referencedNumbers: number[]
  citations: Record<string, number[]>
}

export function checkDevotionSwap(id: number, targetId: number) {
  return viaServerFn<SwapCheck>(
    () => getSwapCheckFn({data: {id, targetId}}),
    () => request<SwapCheck>(`/devotions/${id}/swap-check?targetId=${targetId}`),
  )
}

export function toggleDevotionField(id: number, field: string) {
  return viaServerFn<Devotion>(
    () => toggleDevotionFieldFn({data: {id, field}}),
    () => request<Devotion>(`/devotions/${id}/toggle/${field}`, {method: 'PATCH'}),
  )
}

export function fetchDevotionStats() {
  return viaServerFn<DevotionStats>(
    () => getDevotionStatsFn(),
    () => request<DevotionStats>('/devotions/stats'),
  )
}

export function fetchScriptureStats(params?: {search?: string; limit?: number}) {
  return viaServerFn<ScriptureStats[]>(
    () => getScriptureStatsFn({data: queryParams(params)}),
    () => request<ScriptureStats[]>(`/devotions/stats/scriptures${buildQueryString(params)}`),
  )
}

export function fetchSpeakerStats() {
  return viaServerFn<SpeakerStats>(
    () => getSpeakerStatsFn(),
    () => request<SpeakerStats>('/devotions/stats/speakers'),
  )
}

export function fetchNextDevotionNumber() {
  return viaServerFn<{next: number}>(
    () => getNextDevotionNumberFn(),
    () => request<{next: number}>('/devotions/next-number'),
  )
}

export function importDevotionsXlsx(data: string, filename: string) {
  return viaServerFn<ImportResult>(
    () => importDevotionsXlsxFn({data: {data, filename}}),
    () =>
      request<ImportResult>('/devotions/import', {
        method: 'POST',
        body: JSON.stringify({data, filename}),
      }),
  )
}

export function importPublishingGuide(
  entries: Array<{
    number: number
    title?: string
    youtubeDescription?: string
    facebookDescription?: string
    podcastDescription?: string
  }>,
) {
  return viaServerFn<GuideImportResult>(
    () => importPublishingGuideFn({data: {entries}}),
    () =>
      request<GuideImportResult>('/devotions/import-guide', {
        method: 'POST',
        body: JSON.stringify({entries}),
      }),
  )
}

function titleCase(str: string): string {
  return str.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase())
}

// Song upload template generation
const SONG_SERIES: Record<string, {name: string; hashtag: string}> = {
  original: {name: 'Songs I Love to Sing', hashtag: 'songsilovetosing'},
  favorite: {name: 'My Take on Your Favorite Songs', hashtag: 'mytakeonyourfavoritesongs'},
}

export function generateSongTitle(devotion: Devotion): string | null {
  if (!devotion.songName) return null
  const series = SONG_SERIES[devotion.devotionType]
  if (!series) return null
  return `${titleCase(devotion.songName)} - ${series.name} - CBC`
}

export function generateSongDescription(devotion: Devotion): string | null {
  if (!devotion.songName) return null
  const series = SONG_SERIES[devotion.devotionType]
  if (!series) return null
  const year = devotion.date.split('-')[0]
  return [
    series.name,
    titleCase(devotion.songName),
    'Dr. Brad Weniger, Sr. | Pastor',
    `#cbc #cbcwoodbridge #${series.hashtag}`,
    'CBC - Central Baptist Church (Woodbridge, VA)',
    `Copyright \u00A9 ${year}`,
  ].join('\n\n')
}

export function youtubeSearchUrl(number: number): string {
  const query = `From the Shepherd to the Sheep #${String(number).padStart(3, '0')} CBC`
  return `https://www.youtube.com/@cbcwoodbridgeva/search?query=${encodeURIComponent(query)}`
}

// Platform description generation

function formatDevotionDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'})
}

function isTyler(devotion: Devotion): boolean {
  return devotion.devotionType === 'guest' && devotion.guestSpeaker === 'Tyler'
}

function getPastorName(devotion: Devotion): string {
  return isTyler(devotion) ? 'Pastor Candee' : 'Pastor Weniger'
}

export function generateYoutubeDescription(devotion: Devotion): string {
  const year = devotion.date.split('-')[0]
  const tagline = isTyler(devotion)
    ? `Join ${getPastorName(devotion)} for this morning's devotional!`
    : `Join ${getPastorName(devotion)} for daily devotions each morning!`

  return [
    'From the Shepherd to the Sheep',
    `#${String(devotion.number).padStart(3, '0')} - ${formatDevotionDate(devotion.date)}`,
    tagline,
    '#cbc #cbcwoodbridge #dailydevotional',
    'CBC - Central Baptist Church (Woodbridge, VA)',
    `Copyright \u00A9 ${year}`,
  ].join('\n\n')
}

export function generateFacebookDescription(devotion: Devotion): string {
  const year = devotion.date.split('-')[0]
  const tagline = isTyler(devotion)
    ? `Join ${getPastorName(devotion)} for this morning's devotional!`
    : `Join ${getPastorName(devotion)} for daily devotions each morning!`

  return [
    'From the Shepherd to the Sheep',
    `#${String(devotion.number).padStart(3, '0')} - ${formatDevotionDate(devotion.date)}`,
    tagline,
    '#cbc #cbcwoodbridge #dailydevotional',
    'CBC - Central Baptist Church (Woodbridge, VA)',
    `Copyright \u00A9 ${year}`,
  ].join('\n\n')
}

export function generatePodcastDescription(devotion: Devotion): string {
  const year = devotion.date.split('-')[0]
  return [
    'From the Shepherd to the Sheep',
    `#${String(devotion.number).padStart(3, '0')} - ${formatDevotionDate(devotion.date)}`,
    `Join ${getPastorName(devotion)} for this morning's devotional!`,
    '#cbc #cbcwoodbridge #dailydevotional',
    'CBC - Central Baptist Church (Woodbridge, VA)',
    `Copyright \u00A9 ${year}`,
  ].join(' | ')
}

export function generatePodcastTitle(devotion: Devotion): string {
  return `From the Shepherd to the Sheep - #${String(devotion.number).padStart(3, '0')} - CBC`
}

// AI Passage Generation

export interface GeneratedPassage {
  title: string
  bibleReference: string
  talkingPoints: string
  notes: string | null
}

export interface PoolPassage extends GeneratedPassage {
  id: number
  subcode: string | null
  recorded: boolean
  used: boolean
  devotionId: number | null
  createdAt: string
  usedAt: string | null
  scriptureUsageCount: number
  assignedDevotion: {id: number; number: number; title: string | null} | null
}

export function generatePassage() {
  return viaServerFn<GeneratedPassage>(
    () => generatePassageFn(),
    () => request<GeneratedPassage>('/devotions/generate-passage', {method: 'POST'}),
  )
}

export function generatePoolPassages(count: number, topic?: string) {
  return viaServerFn<{generated: number; passages: GeneratedPassage[]}>(
    () => generatePoolPassagesFn({data: {count, topic: topic?.trim() || undefined}}),
    () =>
      request<{generated: number; passages: GeneratedPassage[]}>('/devotions/pool/generate', {
        method: 'POST',
        body: JSON.stringify({count, topic: topic?.trim() || undefined}),
      }),
  )
}

export function fetchPool(params?: {used?: string; limit?: number}) {
  return viaServerFn<PoolPassage[]>(
    () => getPoolFn({data: queryParams(params)}),
    () => request<PoolPassage[]>(`/devotions/pool${buildQueryString(params)}`),
  )
}

export function deletePoolPassage(id: number) {
  return viaServerFn<{success: boolean}>(
    () => deletePoolPassageFn({data: {id}}),
    () => request<{success: boolean}>(`/devotions/pool/${id}`, {method: 'DELETE'}),
  )
}

export function clearUnusedPoolPassages() {
  return viaServerFn<{deleted: number}>(
    () => clearUnusedPoolPassagesFn(),
    () => request<{deleted: number}>('/devotions/pool/unused', {method: 'DELETE'}),
  )
}

/** A pool passage as saved, without the list's usage count and assigned devotion. */
export type PoolPassageRow = Omit<PoolPassage, 'scriptureUsageCount' | 'assignedDevotion'>

/** The fields of a pool passage its detail page edits; only the ones given change. */
export interface PoolPassageUpdate {
  title?: string
  bibleReference?: string
  talkingPoints?: string
  subcode?: string
  recorded?: boolean
}

export function updatePoolPassage(id: number, data: PoolPassageUpdate) {
  return viaServerFn<PoolPassageRow>(
    () => updatePoolPassageFn({data: {id, data: {...data}}}),
    () =>
      request<PoolPassageRow>(`/devotions/pool/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function setPoolPassageRecorded(id: number, recorded: boolean) {
  return updatePoolPassage(id, {recorded})
}

export function pullPassagesForScan(count: number) {
  type Pulled = {
    passages: Array<Omit<GeneratedPassage, 'notes'> & {id: number; subcode: string | null; recorded: boolean}>
    generated: number
    fromPool: number
  }
  return viaServerFn<Pulled>(
    () => pullPassagesForScanFn({data: {count}}),
    () => request<Pulled>('/devotions/pool/pull-for-scan', {method: 'POST', body: JSON.stringify({count})}),
  )
}

export function assignPoolPassage(passageId: number, devotionId: number) {
  return viaServerFn<{passage: PoolPassageRow; devotion: Devotion}>(
    () => assignPoolPassageFn({data: {passageId, devotionId}}),
    () =>
      request<{passage: PoolPassageRow; devotion: Devotion}>('/devotions/pool/assign', {
        method: 'POST',
        body: JSON.stringify({passageId, devotionId}),
      }),
  )
}

// Reads that used to live in the pages, now queried through devotionsQueries
// (src/lib/queries/devotions.ts).

export function fetchDevotionMonths() {
  return viaServerFn<string[]>(
    () => getDevotionMonthsFn(),
    () => request<string[]>('/devotions/months'),
  )
}

/** One scripture reference and every devotion that used it. */
export interface ScriptureMatch {
  reference: string
  count: number
  devotions: {
    id: number
    number: number
    date: string
    devotionType: string
    guestSpeaker: string | null
    bibleReference: string
    originalNumber?: number | null
  }[]
}

export function fetchScriptureLookup(search: string, includeRevisits = false) {
  const params = new URLSearchParams({search})
  if (includeRevisits) params.set('includeRevisits', 'true')
  return viaServerFn<ScriptureMatch[]>(
    () => getScriptureLookupFn({data: Object.fromEntries(params)}),
    () => request<ScriptureMatch[]>(`/devotions/scriptures/lookup?${params.toString()}`),
  )
}

export function fetchDuplicateScriptures() {
  return viaServerFn<ScriptureMatch[]>(
    () => getDuplicateScripturesFn(),
    () => request<ScriptureMatch[]>('/devotions/scriptures/duplicates'),
  )
}

export function fetchDevotionsByNumbers(numbers: number[]): Promise<Devotion[]> {
  if (numbers.length === 0) return Promise.resolve([])
  return viaServerFn<Devotion[]>(
    () => getDevotionsByNumbersFn({data: {numbers: numbers.join(',')}}),
    () => request<Devotion[]>(`/devotions/by-numbers?numbers=${numbers.join(',')}`),
  )
}

export interface ChainAudit {
  currentChain: number[]
  proposedChain: number[]
  missing: {
    number: number
    id: number
    date: string
    type: string
    bibleReference: string | null
    songName: string | null
  }[]
  ignored: number[]
}

export function fetchChainAudit(id: number) {
  return viaServerFn<ChainAudit>(
    () => getChainAuditFn({data: {id}}),
    () => request<ChainAudit>(`/devotions/${id}/chain-audit`),
  )
}

export interface DevotionAudit {
  missingNumbers: number[]
  missingDates: {after: string; before: string; days: number}[]
  duplicateDates: {date: string; devotions: {id: number; number: number}[]}[]
  noReference: {id: number; number: number; date: string; devotionType: string; guestSpeaker: string | null}[]
  guestsNoNumber: {id: number; number: number; date: string; guestSpeaker: string | null}[]
  guestsNoSpeaker: {id: number; number: number; date: string}[]
  speakerGaps: {speaker: string; missing: number[]; duplicates: number[]; range: string}[]
  brokenChains: {
    id: number
    number: number
    date: string
    bibleReference: string | null
    referencedDevotions: number[]
    missing: {number: number; date: string; type: string}[]
  }[]
  mismatchedRevisits: {
    id: number
    number: number
    date: string
    bibleReference: string
    originalNumber: number
    originalDate: string
    originalBibleReference: string | null
  }[]
  chainLineageIssues: {
    id: number
    number: number
    date: string
    rootNumber: number | null
    issueType: 'root-not-found' | 'root-is-revisit' | 'inconsistent-root' | 'missing-siblings'
    detail: string
    related: {number: number; date: string}[]
  }[]
  totalDevotions: number
  numberRange: {min: number; max: number}
  issueCount: number
}

export function fetchDevotionAudit() {
  return viaServerFn<DevotionAudit>(
    () => getDevotionAuditFn(),
    () => request<DevotionAudit>('/devotions/audit'),
  )
}

/** A devotion read off a scanned sheet, before import. */
export interface ParsedScanDevotion {
  date: string
  /** Day-of-week as written on the sheet — cross-checked against the date, never imported. */
  dayOfWeek?: string | null
  number: number
  devotionType: 'original' | 'favorite' | 'guest' | 'revisit'
  subcode: string | null
  guestSpeaker: string | null
  guestNumber: number | null
  referencedDevotions: number[]
  bibleReference: string | null
  songName: string | null
  generatedTitle?: string
  generatedBibleReference?: string
  generatedTalkingPoints?: string
  generatedPassageId?: number
  generatedRecorded?: boolean
  /** Number of the past Tyler devotion this one re-uses instead of a pool passage. */
  reusedFromNumber?: number
  flagged?: boolean
  notes?: string | null
}

export interface ScanDraft {
  id: number
  month: string
  year: number
  count: number
  createdAt: string
}

export interface ScanDraftDetail {
  id: number
  month: string
  year: number
  imagePath: string | null
  data: {devotions: ParsedScanDevotion[]}
}

export function fetchScanDrafts() {
  return viaServerFn<ScanDraft[]>(
    () => getScanDraftsFn(),
    () => request<ScanDraft[]>('/devotions/scan-drafts'),
  )
}

export function fetchScanDraft(id: number) {
  return viaServerFn<ScanDraftDetail>(
    () => getScanDraftFn({data: {id}}),
    () => request<ScanDraftDetail>(`/devotions/scan-drafts/${id}`),
  )
}

export interface PreviousTylerDevotion {
  id: number
  number: number
  date: string
  subcode: string | null
  bibleReference: string | null
  title: string | null
  talkingPoints: string | null
}

export function fetchTylerPrevious() {
  return viaServerFn<PreviousTylerDevotion[]>(
    () => getTylerPreviousFn(),
    () => request<PreviousTylerDevotion[]>('/devotions/tyler-previous'),
  )
}

// Scanning a sheet (the scan page, which owns the row shapes: devotion-scan-page.tsx).

/** A scan draft as the scan page saves it; `image` is a data URL, sent only when it's new. */
export interface ScanDraftInput {
  month: string
  year: number
  devotions: unknown[]
  image?: string | null
}

export function createScanDraft(draft: ScanDraftInput) {
  return viaServerFn<{id: number}>(
    () => createScanDraftFn({data: {...draft}}),
    () => request<{id: number}>('/devotions/scan-drafts', {method: 'POST', body: JSON.stringify(draft)}),
  )
}

export function updateScanDraft(id: number, draft: ScanDraftInput) {
  return viaServerFn<{id: number}>(
    () => updateScanDraftFn({data: {id, data: {...draft}}}),
    () => request<{id: number}>(`/devotions/scan-drafts/${id}`, {method: 'PUT', body: JSON.stringify(draft)}),
  )
}

export function deleteScanDraft(id: number) {
  return viaServerFn<{success: boolean}>(
    () => deleteScanDraftFn({data: {id}}),
    () => request<{success: boolean}>(`/devotions/scan-drafts/${id}`, {method: 'DELETE'}),
  )
}

/** Read a sheet image with Claude Vision. `T` is the page's parsed-sheet type. */
export function parseScanImage<T>(image: string, mediaType: string): Promise<T> {
  return viaServerFn<T>(
    () => parseScanImageFn({data: {image, mediaType}}) as Promise<T>,
    () => request<T>('/devotions/parse-image', {method: 'POST', body: JSON.stringify({image, mediaType})}),
  )
}

/** Re-check a scan's dates and numbering. `T` is the page's issue type. */
export function validateParsedScan<T>(body: {devotions: unknown[]; month: string | null; year: number | null}) {
  return viaServerFn<{issues: T[]}>(
    () => validateParsedScanFn({data: {...body}}) as Promise<{issues: T[]}>,
    () => request<{issues: T[]}>('/devotions/validate-parsed', {method: 'POST', body: JSON.stringify(body)}),
  )
}

/** Which of these devotion numbers already exist. */
export function checkExistingDevotions(numbers: number[]) {
  return viaServerFn<{existing: number[]}>(
    () => checkExistingNumbersFn({data: {numbers}}),
    () => request<{existing: number[]}>('/devotions/check-existing', {method: 'POST', body: JSON.stringify({numbers})}),
  )
}

/** Follow scanned revisits back to their originals. `T` is the page's enrichment type. */
export function enrichParsedDevotions<T>(devotions: unknown[]) {
  return viaServerFn<T[]>(
    () => enrichParsedDevotionsFn({data: {devotions}}) as Promise<T[]>,
    () => request<T[]>('/devotions/enrich-parsed', {method: 'POST', body: JSON.stringify({devotions})}),
  )
}

/** Import the reviewed rows of a scan. */
export function importParsedDevotions(devotions: unknown[]) {
  type Imported = {inserted: number; updated: number; errors: string[]}
  return viaServerFn<Imported>(
    () => importParsedDevotionsFn({data: {devotions}}),
    () => request<Imported>('/devotions/import-parsed', {method: 'POST', body: JSON.stringify({devotions})}),
  )
}
