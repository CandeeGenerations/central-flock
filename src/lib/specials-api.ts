import {viaServerFn} from '@/lib/server-fn'
import {getHymnFn, getHymnsFn} from '@/lib/server-fns/hymns.functions'
import {
  createSpecialFn,
  deleteSpecialFn,
  extractSpecialFromYoutubeFn,
  getSpecialFn,
  getSpecialRepeatWarningsFn,
  getSpecialsByHymnFn,
  getSpecialsByPersonFn,
  getSpecialsFn,
  markSpecialReviewedFn,
  removeSpecialSheetMusicFn,
  updateSpecialFn,
  uploadSpecialSheetMusicFn,
} from '@/lib/server-fns/specials.functions'

const BASE_URL = '/api/specials'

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
    const qs = params.toString()
    return viaServerFn(
      () => getSpecialsFn({data: Object.fromEntries(params)}) as Promise<Special[]>,
      () => request<Special[]>(qs ? `/?${qs}` : '/'),
    )
  },

  get(id: number): Promise<SpecialDetail> {
    return viaServerFn(
      () => getSpecialFn({data: {id}}) as Promise<SpecialDetail>,
      () => request<SpecialDetail>(`/${id}`),
    )
  },

  create(body: CreateSpecialBody): Promise<Special> {
    return viaServerFn(
      () => createSpecialFn({data: body}) as Promise<Special>,
      () => request<Special>('/', {method: 'POST', body: JSON.stringify(body)}),
    )
  },

  update(id: number, body: UpdateSpecialBody): Promise<Special> {
    return viaServerFn(
      () => updateSpecialFn({data: {id, body}}) as Promise<Special>,
      () => request<Special>(`/${id}`, {method: 'PATCH', body: JSON.stringify(body)}),
    )
  },

  markReviewed(id: number): Promise<Special> {
    return viaServerFn(
      () => markSpecialReviewedFn({data: {id}}) as Promise<Special>,
      () => request<Special>(`/${id}/mark-reviewed`, {method: 'POST'}),
    )
  },

  remove(id: number): Promise<{success: true}> {
    return viaServerFn(
      () => deleteSpecialFn({data: {id}}),
      () => request<{success: true}>(`/${id}`, {method: 'DELETE'}),
    )
  },

  uploadSheetMusic(id: number, fileName: string, fileData: string): Promise<{sheetMusicPath: string}> {
    return viaServerFn(
      () => uploadSpecialSheetMusicFn({data: {id, body: {fileName, fileData}}}),
      () =>
        request<{sheetMusicPath: string}>(`/${id}/sheet-music`, {
          method: 'POST',
          body: JSON.stringify({fileName, fileData}),
        }),
    )
  },

  removeSheetMusic(id: number): Promise<{success: true}> {
    return viaServerFn(
      () => removeSpecialSheetMusicFn({data: {id}}),
      () => request<{success: true}>(`/${id}/sheet-music`, {method: 'DELETE'}),
    )
  },

  fromYoutube(url: string): Promise<YoutubeExtraction> {
    return viaServerFn(
      () => extractSpecialFromYoutubeFn({data: {url}}) as Promise<YoutubeExtraction>,
      () =>
        request<YoutubeExtraction>('/from-youtube', {
          method: 'POST',
          body: JSON.stringify({url}),
        }),
    )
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
    const qs = params.toString()
    return viaServerFn(
      () => getSpecialRepeatWarningsFn({data: Object.fromEntries(params)}) as Promise<RepeatWarnings>,
      () => request<RepeatWarnings>(qs ? `/repeat-warnings/check?${qs}` : '/repeat-warnings/check'),
    )
  },

  byPerson(personId: number): Promise<Special[]> {
    return viaServerFn(
      () => getSpecialsByPersonFn({data: {id: personId}}) as Promise<Special[]>,
      () => request<Special[]>(`/by-person/${personId}`),
    )
  },

  byHymn(hymnId: number): Promise<Special[]> {
    return viaServerFn(
      () => getSpecialsByHymnFn({data: {id: hymnId}}) as Promise<Special[]>,
      () => request<Special[]>(`/by-hymn/${hymnId}`),
    )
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
  const page = (n: number) =>
    viaServerFn(
      () => getHymnsFn({data: {pageSize: '200', page: String(n)}}) as Promise<HymnsResponse>,
      async () => {
        const res = await fetch(`/api/hymns?pageSize=200&page=${n}`, {credentials: 'include'})
        if (!res.ok) throw new Error('Failed to load hymns')
        return (await res.json()) as HymnsResponse
      },
    )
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
  return viaServerFn(
    () =>
      (getHymnFn({data: {id}}) as Promise<HymnRow>).catch((error: unknown) => {
        if (error instanceof Error && NO_HYMN.has(error.message)) return null
        throw error
      }),
    async () => {
      const res = await fetch(`/api/hymns/${id}`, {credentials: 'include'})
      if (res.status === 404 || res.status === 400) return null
      if (!res.ok) throw new Error('Failed to load hymn')
      return (await res.json()) as HymnRow
    },
  )
}
