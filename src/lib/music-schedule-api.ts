import {
  addMusicServiceFn,
  copyMusicWeekFn,
  copyServiceOrderFn,
  createMusicWeekFn,
  deleteMusicServiceFn,
  deleteMusicWeekFn,
  getCopySourcesFn,
  getMusicWeekFn,
  getMusicWeekYearsFn,
  getMusicWeeksFn,
  getNextEpisodeFn,
  rewriteBoothLineFn,
  saveBoothLinesFn,
  saveMusicLinesFn,
  saveServiceAsDefaultFn,
  searchMusicHymnsFn,
  updateMusicServiceFn,
  updateMusicWeekFn,
} from '@/lib/server-fns/music-schedules.functions'

import type {BoothLine, HymnBook, MusicBoothSlot, OrderLine} from './music-schedule-core'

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

/** A service as stored: what adding or updating one answers (the week view's derived fields aren't in it). */
export type MusicServiceRow = Omit<
  MusicService,
  | 'dayOfWeek'
  | 'nameOverride'
  | 'timeOverride'
  | 'musicHeadingOverride'
  | 'boothHeadingOverride'
  | 'nameDefault'
  | 'timeDefault'
  | 'musicHeadingDefault'
  | 'boothHeadingDefault'
  | 'lines'
  | 'boothLines'
> & {musicScheduleId: number}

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

// Each call is a server function (src/lib/server-fns/music-schedules.functions.ts).

export const fetchMusicWeeks = (year?: number) => getMusicWeeksFn({data: year ? {year: String(year)} : undefined})

export const fetchMusicWeekYears = () => getMusicWeekYearsFn()

export const fetchMusicWeek = (id: number) => getMusicWeekFn({data: {id}})

export const createMusicWeek = (weekStart: string) => createMusicWeekFn({data: {weekStart}})

export const updateMusicWeek = (id: number, body: {status?: 'draft' | 'final'; note?: string}) =>
  updateMusicWeekFn({data: {id, body}})

/** Duplicate a week onto another Sunday, contents and all. */
export const copyMusicWeek = (id: number, weekStart: string) => copyMusicWeekFn({data: {id, body: {weekStart}}})

export const deleteMusicWeek = (id: number) => deleteMusicWeekFn({data: {id}})

export const addMusicService = (id: number, body: {name: string; date: string; time?: string}) =>
  addMusicServiceFn({data: {id, body}})

export const updateMusicService = (id: number, serviceId: number, body: Partial<MusicService>) =>
  updateMusicServiceFn({data: {id, serviceId, body}})

export const deleteMusicService = (id: number, serviceId: number) => deleteMusicServiceFn({data: {id, serviceId}})

export const saveMusicLines = (id: number, serviceId: number, lines: LineInput[]) =>
  saveMusicLinesFn({data: {id, serviceId, body: {lines}}})

export const saveBoothLines = (
  id: number,
  serviceId: number,
  boothLines: {slot: MusicBoothSlot; text: string; highlight: boolean}[],
) => saveBoothLinesFn({data: {id, serviceId, body: {boothLines}}})

/** Take a fresh draft for one slot; with no draft the line goes, and the rest come back without `stale`. */
export const rewriteBoothLine = (id: number, serviceId: number, slot: MusicBoothSlot) =>
  rewriteBoothLineFn({data: {id, serviceId, slot}})

export const saveServiceAsDefault = (id: number, serviceId: number) => saveServiceAsDefaultFn({data: {id, serviceId}})

export const fetchCopySources = (excludeServiceId: number) =>
  getCopySourcesFn({data: {exclude: String(excludeServiceId)}})

export const copyServiceOrder = (id: number, serviceId: number, fromServiceId: number) =>
  copyServiceOrderFn({data: {id, serviceId, body: {fromServiceId}}})

export const searchMusicHymns = (q: string) => searchMusicHymnsFn({data: {q}})

export const fetchNextEpisode = (year: number) => getNextEpisodeFn({data: {year: String(year)}})
