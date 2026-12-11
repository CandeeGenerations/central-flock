import type {HistoryPage} from '@/lib/api'
import {getHymnFn, getHymnsFn} from '@/lib/server-fns/hymns.functions'
import {
  createSpecialFn,
  deleteSpecialFn,
  extractSpecialFromYoutubeFn,
  getSpecialFn,
  getSpecialMusicHistoryFn,
  getSpecialRepeatWarningsFn,
  getSpecialsByHymnFn,
  getSpecialsByPersonFn,
  getSpecialsFn,
  markSpecialReviewedFn,
  redoSpecialMusicFn,
  removeSpecialSheetMusicFn,
  restoreSpecialMusicFn,
  undoSpecialMusicFn,
  updateSpecialFn,
  uploadSpecialSheetMusicFn,
} from '@/lib/server-fns/specials.functions'

export type SpecialType = 'solo' | 'duet' | 'trio' | 'group' | 'instrumental' | 'other'
export type SpecialStatus = 'will_perform' | 'needs_review' | 'performed'

// A Special Music performance names its service by service_times.id — the app's
// single service vocabulary. null = a one-off carrying its own serviceLabel,
// which can never be double booked. See docs/adr/0025.

// A Nursery Worker in the nursery for a service she is also singing in.
// Advisory only, derived live, never printed. See docs/adr/0026.
export interface DoubleBooking {
  personId: number
  personName: string
  date: string
  serviceTimeId: number
  serviceName: string
  nurseryAssignmentId: number
  nurseryWorkerId: number
  nurserySlot: number
  specialMusicId: number
  specialMusicTitle: string | null
}

export const SPECIAL_TYPE_LABELS: Record<SpecialType, string> = {
  solo: 'Solo',
  duet: 'Duet',
  trio: 'Trio',
  group: 'Group',
  instrumental: 'Instrumental',
  other: 'Other',
}

export const SPECIAL_STATUS_LABELS: Record<SpecialStatus, string> = {
  will_perform: 'Will Perform',
  needs_review: 'Needs Review',
  performed: 'Performed',
}

export interface SpecialPerformer {
  personId: number
  ordering: number
  firstName: string | null
  lastName: string | null
}

export interface Hymn {
  id: number
  book: 'burgundy' | 'silver'
  number: number
  title: string
  firstLine: string | null
  refrainLine: string | null
}

export interface Special {
  id: number
  date: string
  serviceTimeId: number | null
  serviceLabel: string | null
  // Nullable when this row represents a scheduled-but-unsung Special Music
  // schedule cell (no song chosen yet).
  songTitle: string | null
  hymnId: number | null
  songArranger: string | null
  songWriter: string | null
  type: SpecialType
  status: SpecialStatus
  occasion: string | null
  guestPerformers: string // JSON-encoded string[]
  youtubeUrl: string | null
  sheetMusicPath: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
  performers: SpecialPerformer[]
}

export interface SpecialDetail extends Special {
  hymn: Hymn | null
  doubleBookings: DoubleBooking[]
}

export interface CreateSpecialBody {
  date: string
  serviceTimeId: number | null
  serviceLabel?: string | null
  songTitle?: string | null
  hymnId?: number | null
  songArranger?: string | null
  songWriter?: string | null
  type: SpecialType
  occasion?: string | null
  performerIds?: number[]
  guestPerformers?: string[]
  youtubeUrl?: string | null
  notes?: string | null
}

export type UpdateSpecialBody = Partial<CreateSpecialBody> & {status?: SpecialStatus}

export interface YoutubeExtraction {
  videoId: string
  videoTitle: string | null
  videoDescription: string | null
  videoUploadDate: string | null
  date?: string
  songTitle?: string
  type?: SpecialType
  performerSuggestions: {name: string; candidatePersonIds: number[]}[]
  hymnSuggestion?: {hymnId: number; book: string; number: number; title: string; matchedOn: string}
}

export interface RepeatWarnings {
  songRepeat?: {specialId: number; date: string; songTitle: string | null}
  performerRepeats: {personId: number; specialId: number; date: string}[]
}

export interface SpecialsListFilter {
  status?: SpecialStatus[]
  serviceTimeIds?: number[]
  type?: SpecialType[]
  q?: string
}

export const specialsApi = {
  list(filter: SpecialsListFilter = {}): Promise<Special[]> {
    const params = new URLSearchParams()
    if (filter.status?.length) params.set('status', filter.status.join(','))
    if (filter.serviceTimeIds?.length) params.set('serviceTimeId', filter.serviceTimeIds.join(','))
    if (filter.type?.length) params.set('type', filter.type.join(','))
    if (filter.q) params.set('q', filter.q)
    return getSpecialsFn({data: Object.fromEntries(params)}) as Promise<Special[]>
  },

  get(id: number): Promise<SpecialDetail> {
    return getSpecialFn({data: {id}}) as Promise<SpecialDetail>
  },

  create(body: CreateSpecialBody): Promise<Special> {
    return createSpecialFn({data: body}) as Promise<Special>
  },

  update(id: number, body: UpdateSpecialBody): Promise<Special> {
    return updateSpecialFn({data: {id, body}}) as Promise<Special>
  },

  markReviewed(id: number): Promise<Special> {
    return markSpecialReviewedFn({data: {id}}) as Promise<Special>
  },

  remove(id: number): Promise<{success: true}> {
    return deleteSpecialFn({data: {id}})
  },

  uploadSheetMusic(id: number, fileName: string, fileData: string): Promise<{sheetMusicPath: string}> {
    return uploadSpecialSheetMusicFn({data: {id, body: {fileName, fileData}}})
  },

  removeSheetMusic(id: number): Promise<{success: true}> {
    return removeSpecialSheetMusicFn({data: {id}})
  },

  fromYoutube(url: string): Promise<YoutubeExtraction> {
    return extractSpecialFromYoutubeFn({data: {url}}) as Promise<YoutubeExtraction>
  },

  repeatWarnings(input: {
    songTitle?: string
    hymnId?: number | null
    performerIds?: number[]
    excludeSpecialId?: number
  }): Promise<RepeatWarnings> {
    const params = new URLSearchParams()
    if (input.songTitle) params.set('songTitle', input.songTitle)
    if (input.hymnId != null) params.set('hymnId', String(input.hymnId))
    if (input.performerIds?.length) params.set('performerIds', input.performerIds.join(','))
    if (input.excludeSpecialId != null) params.set('excludeSpecialId', String(input.excludeSpecialId))
    return getSpecialRepeatWarningsFn({data: Object.fromEntries(params)}) as Promise<RepeatWarnings>
  },

  byPerson(personId: number): Promise<Special[]> {
    return getSpecialsByPersonFn({data: {id: personId}}) as Promise<Special[]>
  },

  byHymn(hymnId: number): Promise<Special[]> {
    return getSpecialsByHymnFn({data: {id: hymnId}}) as Promise<Special[]>
  },

  // Special Music History (docs/adr/0047), read a page at a time through the shared History slide-over.
  history(cursor?: number): Promise<HistoryPage> {
    return getSpecialMusicHistoryFn({data: {cursor}})
  },

  undo() {
    return undoSpecialMusicFn()
  },

  redo() {
    return redoSpecialMusicFn()
  },

  restore(id: number) {
    return restoreSpecialMusicFn({data: {id}})
  },
}

export function parseGuestPerformers(json: string | null | undefined): string[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json) as unknown
    if (Array.isArray(parsed)) return parsed.filter((s): s is string => typeof s === 'string')
  } catch {
    /* fall through */
  }
  return []
}

export function performerDisplayName(p: SpecialPerformer): string {
  return [p.firstName, p.lastName].filter(Boolean).join(' ') || `#${p.personId}`
}

// Hymns for the Specials song picker.
export interface HymnRow {
  id: number
  book: 'burgundy' | 'silver'
  number: number
  title: string
  firstLine: string | null
  refrainLine: string | null
  author: string | null
  composer: string | null
  tune: string | null
  meter: string | null
  topics: string[]
  scriptureRefs: string[]
  notes: string | null
}

interface HymnsResponse {
  hymns: HymnRow[]
  total: number
}

/** Every hymn, 200 a page, for the song picker. */
export async function fetchAllHymns(): Promise<HymnRow[]> {
  const page = (n: number) => getHymnsFn({data: {pageSize: '200', page: String(n)}}) as Promise<HymnsResponse>
  const first = await page(1)
  const totalPages = Math.ceil(first.total / 200)
  if (totalPages <= 1) return first.hymns
  const remaining = await Promise.all(Array.from({length: totalPages - 1}, (_, i) => page(i + 2).then((d) => d.hymns)))
  return [first.hymns, ...remaining].flat()
}

// A hymn that doesn't exist (or a bad id) reads as "no hymn" (null). Anything else, such as the
// server being unreachable, is an error, so the picker can say so instead of showing no hymn.
const NO_HYMN = new Set(['Hymn not found', 'Invalid id'])

export async function fetchHymn(id: number): Promise<HymnRow | null> {
  return (getHymnFn({data: {id}}) as Promise<HymnRow>).catch((error: unknown) => {
    if (error instanceof Error && NO_HYMN.has(error.message)) return null
    throw error
  })
}
