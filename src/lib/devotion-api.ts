import type {HistoryPage} from '@/lib/api'
import {
  analyzeBibleVersesFn,
  applyChainRepairsFn,
  assignPoolPassageFn,
  checkExistingNumbersFn,
  clearUnusedPoolPassagesFn,
  createBackfillDevotionsFn,
  createDevotionFn,
  createScanDraftFn,
  deleteDevotionFn,
  deletePoolPassageFn,
  deleteScanDraftFn,
  enrichParsedDevotionsFn,
  fixChainRootFn,
  generatePassageFn,
  generatePoolPassagesFn,
  getBackfillCandidatesFn,
  getChainAuditFn,
  getChainRepairPlanFn,
  getDevotionAuditFn,
  getDevotionById,
  getDevotionHistoryFn,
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
  linkGuestReairsFn,
  lookupBackfillVideoFn,
  parseScanImageFn,
  pullPassagesForScanFn,
  redoDevotionChangeFn,
  restoreDevotionsFn,
  suggestBackfillReferenceFn,
  swapDevotionsFn,
  toggleDevotionFieldFn,
  undoDevotionChangeFn,
  updateChainIgnoresFn,
  updateDevotionFn,
  updatePoolPassageFn,
  updateScanDraftFn,
  validateParsedScanFn,
} from '@/lib/server-fns/devotions.functions'

// Devotions' API. Each call is a server function (src/lib/server-fns/devotions.functions.ts).

// The values a query string would carry: set ones only, as text, as buildQueryString sends them.
function queryParams(params?: Record<string, string | number | undefined>): Record<string, string> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query[key] = String(value)
  }
  return query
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
  return getDevotionsPage({data: queryParams(params)})
}

export function fetchDevotion(id: number) {
  return getDevotionById({data: {id}})
}

export function createDevotion(data: Partial<Devotion>) {
  return createDevotionFn({data: {...data}})
}

export interface BibleVerseAnalysis {
  result: string
  videoId: string
  transcriptSegments: number
}

export function analyzeBibleVerses(url: string) {
  return analyzeBibleVersesFn({data: {url}})
}

// Backfilling missing devotions from YouTube (server/services/devotion-backfill.ts)

export interface BackfillCandidate {
  number: number
  /** The Bible reference a later revisit of this number carries, when one does. */
  chainReference: string | null
  /** Later revisits that point back at this number, newest first. */
  revisitedBy: number[]
}

export interface BackfillVideo {
  number: number
  videoId: string
  title: string
  date: string | null
  publishDate: string | null
  dateMismatch: boolean
  isRevisit: boolean
  /** Null when YouTube's page didn't say. */
  hasCaptions: boolean | null
  description: string | null
}

export interface BackfillRowInput {
  number: number
  date: string
  devotionType: 'original' | 'favorite' | 'revisit'
  bibleReference: string
  songName?: string | null
  revisitOf?: number | null
  youtubeDescription?: string | null
}

export function fetchBackfillCandidates(): Promise<BackfillCandidate[]> {
  return getBackfillCandidatesFn()
}

export function lookupBackfillVideo(number: number): Promise<BackfillVideo> {
  return lookupBackfillVideoFn({data: {number}})
}

export function suggestBackfillReference(
  videoId: string,
): Promise<{reference: string | null; songName: string | null}> {
  return suggestBackfillReferenceFn({data: {videoId}})
}

export function createBackfillDevotions(
  rows: BackfillRowInput[],
): Promise<{created: number[]; failed: {number: number; error: string}[]}> {
  return createBackfillDevotionsFn({data: {rows}})
}

/** Why a chain fix adds a number: the chain ended at a revisit, a sibling revisit, or a verse match. */
export type ChainRepairReason = 'root' | 'sibling' | 'verse'

export interface ChainRepair {
  id: number
  number: number
  date: string
  bibleReference: string | null
  oldChain: number[]
  newChain: number[]
  added: {number: number; date: string; reason: ChainRepairReason}[]
}

export interface ChainRepairPlan {
  repairs: ChainRepair[]
  skipped: {id: number; number: number; date: string; reason: string; choices?: number[]; waitingOn?: number}[]
}

export function fetchChainRepairPlan(): Promise<ChainRepairPlan> {
  return getChainRepairPlanFn()
}

/** Write the chosen chain fixes; `stale`: changed since the plan was made; `blocked`: leaned on a fix that wasn't written. */
export function applyChainRepairs(repairs: Pick<ChainRepair, 'id' | 'oldChain' | 'newChain'>[]) {
  return applyChainRepairsFn({data: {repairs}})
}

export function fixChainRoot(id: number) {
  return fixChainRootFn({data: {id}})
}

/** Insert devotion numbers into a revisit's chain; earlier revisits in it get them too where they fit. */
export function insertIntoChain(id: number, numbers: number[]) {
  return insertIntoChainFn({data: {id, numbers}})
}

/** Mark guest devotionals as re-airs: each gets `number` (an earlier airing by the same speaker) and its chain. */
export function linkGuestReairs(links: {id: number; number: number}[]) {
  return linkGuestReairsFn({data: {links}})
}

/** Add and/or remove numbers from a devotion's chain ignores (for a guest: "not a re-air of"). */
export function updateChainIgnores(id: number, body: {add?: number[]; remove?: number[]}) {
  return updateChainIgnoresFn({data: {id, ...body}})
}

export function updateDevotion(id: number, data: Partial<Devotion>) {
  return updateDevotionFn({data: {id, data: {...data}}})
}

export function deleteDevotion(id: number) {
  return deleteDevotionFn({data: {id}})
}

// Swap content (box model) between two devotions; number+date stay, passages follow content.
export function swapDevotions(id: number, targetId: number) {
  return swapDevotionsFn({data: {id, targetId}})
}

export interface SwapCheck {
  referencedNumbers: number[]
  citations: Record<string, number[]>
}

export function checkDevotionSwap(id: number, targetId: number) {
  return getSwapCheckFn({data: {id, targetId}})
}

export function toggleDevotionField(id: number, field: string) {
  return toggleDevotionFieldFn({data: {id, field}})
}

export function fetchDevotionStats() {
  return getDevotionStatsFn()
}

export function fetchScriptureStats(params?: {search?: string; limit?: number}) {
  return getScriptureStatsFn({data: queryParams(params)})
}

export function fetchSpeakerStats() {
  return getSpeakerStatsFn()
}

export function fetchNextDevotionNumber() {
  return getNextDevotionNumberFn()
}

export function importDevotionsXlsx(data: string, filename: string) {
  return importDevotionsXlsxFn({data: {data, filename}})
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
  return importPublishingGuideFn({data: {entries}})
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

/** An earlier use whose talking points a Bot-added Passage repeats (server/services/passage-bots.ts). */
export interface PassageWarning {
  kind: 'similar-points'
  earlier: string
  earlierTitle: string | null
  earlierPoints: string
  sharedVerses: string
  reason: string
  method: 'claude' | 'word-overlap'
}

export interface PoolPassage extends GeneratedPassage {
  id: number
  /** Where it came from: a Bot (Grok), the in-app generator (Claude), or typed in. */
  source: 'grok' | 'claude' | 'manual'
  warnings: PassageWarning[]
  subcode: string | null
  /** The day it was written for (YYYY-MM-DD): the scan puts it on that day's devotion first. */
  plannedDate: string | null
  recorded: boolean
  used: boolean
  devotionId: number | null
  createdAt: string
  usedAt: string | null
  scriptureUsageCount: number
  assignedDevotion: {id: number; number: number; title: string | null} | null
}

export function generatePassage() {
  return generatePassageFn()
}

export function generatePoolPassages(count: number, topic?: string) {
  return generatePoolPassagesFn({data: {count, topic: topic?.trim() || undefined}})
}

export function fetchPool(params?: {used?: string; limit?: number}) {
  return getPoolFn({data: queryParams(params)})
}

export function deletePoolPassage(id: number) {
  return deletePoolPassageFn({data: {id}})
}

export function clearUnusedPoolPassages() {
  return clearUnusedPoolPassagesFn()
}

/** A pool passage as saved, without the list's usage count and assigned devotion. */
export type PoolPassageRow = Omit<PoolPassage, 'scriptureUsageCount' | 'assignedDevotion' | 'warnings'> & {
  /** Stored JSON; the list parses it. */
  warnings: string
}

/** The fields of a pool passage its detail page edits; only the ones given change. */
export interface PoolPassageUpdate {
  title?: string
  bibleReference?: string
  talkingPoints?: string
  subcode?: string
  notes?: string
  /** YYYY-MM-DD, or '' to clear it. */
  plannedDate?: string
  recorded?: boolean
}

export function updatePoolPassage(id: number, data: PoolPassageUpdate) {
  return updatePoolPassageFn({data: {id, data: {...data}}})
}

export function setPoolPassageRecorded(id: number, recorded: boolean) {
  return updatePoolPassage(id, {recorded})
}

/** One Passage per slot, by its devotion date: a Passage planned for that day goes there first. */
export function pullPassagesForScan(dates: string[]) {
  return pullPassagesForScanFn({data: {dates}})
}

export function assignPoolPassage(passageId: number, devotionId: number) {
  return assignPoolPassageFn({data: {passageId, devotionId}})
}

// Reads that used to live in the pages, now queried through devotionsQueries
// (src/lib/queries/devotions.ts).

export function fetchDevotionMonths() {
  return getDevotionMonthsFn()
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
  return getScriptureLookupFn({data: Object.fromEntries(params)})
}

export function fetchDuplicateScriptures() {
  return getDuplicateScripturesFn()
}

export function fetchDevotionsByNumbers(numbers: number[]): Promise<Devotion[]> {
  if (numbers.length === 0) return Promise.resolve([])
  return getDevotionsByNumbersFn({data: {numbers: numbers.join(',')}})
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
  return getChainAuditFn({data: {id}})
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
  /** Guest re-airs whose chain points at the wrong devotionals. */
  guestReairIssues: {
    id: number
    number: number
    date: string
    guestSpeaker: string | null
    issueType: 'not-found' | 'not-same-speaker' | 'out-of-order' | 'root-is-reair' | 'verse-mismatch'
    detail: string
  }[]
  /** Unlinked guest devotionals that look like a re-air of an earlier one by the same speaker. */
  possibleGuestReairs: {
    id: number
    number: number
    date: string
    guestSpeaker: string | null
    guestNumber: number | null
    bibleReference: string | null
    reason: 'subcode' | 'same-subcode' | 'same-verse'
    daysLater: number
    candidate: {id: number; number: number; date: string; guestNumber: number | null; bibleReference: string | null}
    proposedChain: number[]
  }[]
  totalDevotions: number
  numberRange: {min: number; max: number}
  issueCount: number
}

export function fetchDevotionAudit() {
  return getDevotionAuditFn()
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
  return getScanDraftsFn()
}

export function fetchScanDraft(id: number) {
  return getScanDraftFn({data: {id}})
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
  return getTylerPreviousFn()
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
  return createScanDraftFn({data: {...draft}})
}

export function updateScanDraft(id: number, draft: ScanDraftInput) {
  return updateScanDraftFn({data: {id, data: {...draft}}})
}

export function deleteScanDraft(id: number) {
  return deleteScanDraftFn({data: {id}})
}

/** Read a sheet image with Claude Vision. `T` is the page's parsed-sheet type. */
export function parseScanImage<T>(image: string, mediaType: string): Promise<T> {
  return parseScanImageFn({data: {image, mediaType}}) as Promise<T>
}

/** Re-check a scan's dates and numbering. `T` is the page's issue type. */
export function validateParsedScan<T>(body: {devotions: unknown[]; month: string | null; year: number | null}) {
  return validateParsedScanFn({data: {...body}}) as Promise<{issues: T[]}>
}

/** Which of these devotion numbers already exist. */
export function checkExistingDevotions(numbers: number[]) {
  return checkExistingNumbersFn({data: {numbers}})
}

/** Follow scanned revisits back to their originals. `T` is the page's enrichment type. */
export function enrichParsedDevotions<T>(devotions: unknown[]) {
  return enrichParsedDevotionsFn({data: {devotions}}) as Promise<T[]>
}

/** Import the reviewed rows of a scan. */
export function importParsedDevotions(devotions: unknown[]) {
  return importParsedDevotionsFn({data: {devotions}})
}

// Devotion History (plans/central-flock-mcp.md decision 37), read a page at a time through the shared
// History slide-over.
export const devotionHistoryApi = {
  history(cursor?: number): Promise<HistoryPage> {
    return getDevotionHistoryFn({data: {cursor}})
  },
  undo() {
    return undoDevotionChangeFn()
  },
  redo() {
    return redoDevotionChangeFn()
  },
  restore(id: number) {
    return restoreDevotionsFn({data: {id}})
  },
}
