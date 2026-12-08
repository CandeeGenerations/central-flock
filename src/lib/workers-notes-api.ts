import {
  createWorkersNotesEditionFn,
  deleteBettyLukensStoryFn,
  deleteWorkersNotesEditionFn,
  deleteYearlyThemeFn,
  getBettyLukensStoriesFn,
  getWorkersNotesEditionFn,
  getWorkersNotesEditionsFn,
  getYearlyThemeFn,
  getYearlyThemesFn,
  saveBettyLukensStoryFn,
  saveWorkersNotesBlocksFn,
  saveWorkersNotesLessonsFn,
  saveWorkersNotesMonthsFn,
  saveYearlyThemeFn,
  searchWorkersNotesHymnsFn,
  updateWorkersNotesEditionFn,
} from '@/lib/server-fns/workers-notes.functions'

import type {LessonKind, ResolvedLessonRow} from './workers-notes-core'

export type BlockKind = 'note' | 'spacer' | 'next_term_forms' | 'growth_plan' | 'month_themes'

export interface WorkersNotesBlock {
  id?: number
  kind: BlockKind
  text: string
  bold: boolean
}

export interface WorkersNotesMonth {
  id?: number
  month: number
  hymnId: number | null
  songTitleOverride: string | null
  motto: string
  verse: string
  hymnBook: 'burgundy' | 'silver' | null
  hymnNumber: number | null
  hymnTitle: string | null
}

export interface YearlyTheme {
  id: number
  year: number
  songTitle: string
  songCredit: string
  chorusLyrics: string
  tagLyrics: string
  verseText: string
  verseRef: string
  growthPlan: string
}

export interface BettyLukensStory {
  number: number
  title: string
  page: number | null
  lastPoints: string | null
}

export interface WorkersNotesEditionSummary {
  id: number
  scheduleId: number
  year: number
  term: number
  startingLessonNumber: number
  scopeLabel: string
  status: 'draft' | 'final'
  scopeStart: string | null
  scopeEnd: string | null
  createdAt: string
  updatedAt: string
}

export interface WorkersNotesEdition extends WorkersNotesEditionSummary {
  theme: YearlyTheme | null
  blocks: WorkersNotesBlock[]
  months: WorkersNotesMonth[]
  lessonRows: ResolvedLessonRow[]
}

export interface LessonRowPayload {
  kind: LessonKind
  date: string | null
  specialLesson: string
  text: string
}

export const workersNotesKeys = {
  all: ['workers-notes'] as const,
  list: ['workers-notes', 'list'] as const,
  detail: (id: number | string) => ['workers-notes', 'detail', Number(id)] as const,
  themes: ['workers-notes', 'themes'] as const,
  theme: (year: number | string) => ['workers-notes', 'themes', Number(year)] as const,
  stories: ['workers-notes', 'stories'] as const,
  hymns: (q: string) => ['workers-notes', 'hymns', q] as const,
}

// Each call is a server function (src/lib/server-fns/workers-notes.functions.ts).

export const fetchWorkersNotesEditions = () => getWorkersNotesEditionsFn()

export const fetchWorkersNotesEdition = (id: number) => getWorkersNotesEditionFn({data: {id}})

/** The new edition; the answer has no `scopeStart`/`scopeEnd` (the list refetch brings them). */
export const createWorkersNotesEdition = (body: {year: number; term: number; startingLessonNumber?: number}) =>
  createWorkersNotesEditionFn({data: body})

export const updateWorkersNotesEdition = (
  id: number,
  body: {status?: 'draft' | 'final'; startingLessonNumber?: number},
) => updateWorkersNotesEditionFn({data: {id, body}})

export const deleteWorkersNotesEdition = (id: number) => deleteWorkersNotesEditionFn({data: {id}})

export const saveWorkersNotesBlocks = (id: number, blocks: WorkersNotesBlock[]) =>
  saveWorkersNotesBlocksFn({data: {id, body: {blocks}}})

export const saveWorkersNotesMonths = (
  id: number,
  months: {month: number; hymnId: number | null; songTitleOverride: string | null; motto: string; verse: string}[],
) => saveWorkersNotesMonthsFn({data: {id, body: {months}}})

export const saveWorkersNotesLessons = (id: number, rows: LessonRowPayload[]) =>
  saveWorkersNotesLessonsFn({data: {id, body: {rows}}})

export interface HymnOption {
  id: number
  book: 'burgundy' | 'silver'
  number: number
  title: string
}

export const searchHymns = (q: string) => searchWorkersNotesHymnsFn({data: {q}})

export const fetchYearlyThemes = () => getYearlyThemesFn()

export const fetchYearlyTheme = (year: number) => getYearlyThemeFn({data: {year}})

export const saveYearlyTheme = (year: number, body: Omit<YearlyTheme, 'id' | 'year'>) =>
  saveYearlyThemeFn({data: {year, body}})

export const deleteYearlyTheme = (year: number) => deleteYearlyThemeFn({data: {year}})

export const fetchBettyLukensStories = () => getBettyLukensStoriesFn()

export const saveBettyLukensStory = (
  number: number,
  body: {title?: string; page?: number | null; lastPoints?: string | null},
) => saveBettyLukensStoryFn({data: {number, body}})

export const deleteBettyLukensStory = (number: number) => deleteBettyLukensStoryFn({data: {number}})
