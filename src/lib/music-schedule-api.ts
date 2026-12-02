import type {BoothLine, HymnBook, MusicBoothSlot, OrderLine} from './music-schedule-core'

const BASE_URL = '/api/schedules/music'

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
  if (res.status === 204) return undefined as T
  return res.json()
}

export interface HymnOption {
  id: number
  book: HymnBook
  number: number
  title: string
}

export interface MusicWeekSummary {
  id: number
  weekStart: string
  label: string
  /** Free working note about the week — searchable, never printed. */
  note: string
  /** Readiness warnings for the week, from the same check the week view runs. */
  warningCount: number
  status: 'draft' | 'final'
  scopeLabel: string
  serviceCount: number
  /** Occasions on this week's meeting services, for the list. */
  occasions: string[]
  episodeFirst: number | null
  episodeLast: number | null
  updatedAt: string
}

export interface MusicService {
  id: number
  serviceTimeId: number | null
  name: string
  musicHeading: string
  boothHeading: string
  date: string
  dayOfWeek: number
  time: string | null
  meeting: boolean
  uploaded: boolean
  episodeNumber: number | null
  title: string
  titleNote: string
  titleHighlight: boolean
  scripture: string
  scriptureNote: string
  scriptureHighlight: boolean
  /** This week's order is its own; creating the next week never copies from it. */
  standalone: boolean
  /** Printed on the heading row; this week only. */
  occasion: string
  sortOrder: number
  /** What is stored on the row — blank means "use the Service Time's value". */
  nameOverride: string
  timeOverride: string | null
  musicHeadingOverride: string
  boothHeadingOverride: string
  /** What a blank override falls back to, so the editor can show it as a hint. */
  nameDefault: string
  timeDefault: string | null
  musicHeadingDefault: string
  boothHeadingDefault: string
  lines: OrderLine[]
  boothLines: (BoothLine & {stale: boolean})[]
}

export interface MusicFooterBlock {
  kind: 'quote' | 'note' | 'spacer'
  text: string
  bold?: boolean
}

export interface MusicWeek {
  id: number
  weekStart: string
  label: string
  note: string
  status: 'draft' | 'final'
  scopeLabel: string
  updatedAt: string
  /** A later week already exists — marking Standalone now won't change it. */
  laterWeekExists: boolean
  /** Photos from the Schedule Scan this week was created from, while they are kept. */
  scanPhotos: string[]
  services: MusicService[]
  footer: {blocks: MusicFooterBlock[]; imagePath: string | null; placement: 'last' | 'every' | 'never'}
}

/** The wire shape for a line write — omits the joined hymn columns. */
export interface LineInput {
  kind: OrderLine['kind']
  role: OrderLine['role']
  hymnId: number | null
  freeSongTitle: string | null
  suffix: string
  leftText: string
  text: string
  merged: boolean | null
  align: OrderLine['align']
  bold: boolean | null
  italic: boolean
  highlight: boolean
  boothHighlight: boolean
  sticky: boolean
  booth: OrderLine['booth']
  boothLabel: string
  boothNote: string
  musicSheet: boolean
  noteColumn: OrderLine['noteColumn']
  boothOneLine: boolean
}

// Every music schedule key starts with 'music-schedules'. Reads go through musicScheduleQueries
// (src/lib/queries/music-schedule.ts).
export const musicScheduleKeys = {
  all: ['music-schedules'] as const,
  /** Prefix of every week list (each year and all years). */
  lists: ['music-schedules', 'list'] as const,
  list: (year?: number) => ['music-schedules', 'list', year ?? 'all'] as const,
  years: ['music-schedules', 'years'] as const,
  detail: (id: number | string) => ['music-schedules', 'detail', Number(id)] as const,
  hymns: (q: string) => ['music-schedules', 'hymns', q] as const,
  copySources: (excludeServiceId: number | string) =>
    ['music-schedules', 'copy-sources', Number(excludeServiceId)] as const,
}

export const fetchMusicWeeks = (year?: number) => request<MusicWeekSummary[]>(year ? `/?year=${year}` : '/')

export const fetchMusicWeekYears = () => request<number[]>('/years')

export const fetchMusicWeek = (id: number) => request<MusicWeek>(`/${id}`)

export const createMusicWeek = (weekStart: string) =>
  request<{id: number; weekStart: string}>('/', {method: 'POST', body: JSON.stringify({weekStart})})

export const updateMusicWeek = (id: number, body: {status?: 'draft' | 'final'; note?: string}) =>
  request<{id: number; status: string; note: string}>(`/${id}`, {method: 'PATCH', body: JSON.stringify(body)})

/** Duplicate a week onto another Sunday, contents and all. */
export const copyMusicWeek = (id: number, weekStart: string) =>
  request<{id: number; weekStart: string}>(`/${id}/copy`, {method: 'POST', body: JSON.stringify({weekStart})})

export const deleteMusicWeek = (id: number) => request<void>(`/${id}`, {method: 'DELETE'})

export const addMusicService = (id: number, body: {name: string; date: string; time?: string}) =>
  request<MusicService>(`/${id}/services`, {method: 'POST', body: JSON.stringify(body)})

export const updateMusicService = (id: number, serviceId: number, body: Partial<MusicService>) =>
  request<MusicService>(`/${id}/services/${serviceId}`, {method: 'PATCH', body: JSON.stringify(body)})

export const deleteMusicService = (id: number, serviceId: number) =>
  request<void>(`/${id}/services/${serviceId}`, {method: 'DELETE'})

export const saveMusicLines = (id: number, serviceId: number, lines: LineInput[]) =>
  request<{lines: OrderLine[]}>(`/${id}/services/${serviceId}/lines`, {
    method: 'PUT',
    body: JSON.stringify({lines}),
  })

export const saveBoothLines = (
  id: number,
  serviceId: number,
  boothLines: {slot: MusicBoothSlot; text: string; highlight: boolean}[],
) =>
  request<{boothLines: (BoothLine & {stale: boolean})[]}>(`/${id}/services/${serviceId}/booth-lines`, {
    method: 'PUT',
    body: JSON.stringify({boothLines}),
  })

export const rewriteBoothLine = (id: number, serviceId: number, slot: MusicBoothSlot) =>
  request<{boothLines: (BoothLine & {stale: boolean})[]}>(`/${id}/services/${serviceId}/booth-lines/${slot}/rewrite`, {
    method: 'POST',
  })

export const saveServiceAsDefault = (id: number, serviceId: number) =>
  request<{serviceTimeId: number; lines: number}>(`/${id}/services/${serviceId}/save-as-default`, {method: 'POST'})

export interface CopySource {
  id: number
  weekId: number
  weekStart: string
  date: string
  name: string
  serviceTimeId: number | null
  occasion: string
  musicHeading: string
  standalone: boolean
  title: string
  lineCount: number
}

export const fetchCopySources = (excludeServiceId: number) =>
  request<CopySource[]>(`/copy-sources?exclude=${excludeServiceId}`)

export const copyServiceOrder = (id: number, serviceId: number, fromServiceId: number) =>
  request<{ok: true}>(`/${id}/services/${serviceId}/copy-order`, {
    method: 'POST',
    body: JSON.stringify({fromServiceId}),
  })

export const searchMusicHymns = (q: string) => request<HymnOption[]>(`/hymns?q=${encodeURIComponent(q)}`)

export const fetchNextEpisode = (year: number) => request<{year: number; next: number}>(`/episodes/next?year=${year}`)
