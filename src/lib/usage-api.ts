import {getPageEntityFn, getRecentsFn, getSectionScoresFn, recordVisitFn} from '@/lib/server-fns/usage.functions'

export interface RecentEntity {
  path: string
  entityType: string
  typeLabel: string
  label: string
  score: number
}

// Fire-and-forget: log a navigation. Never throws into the UI.
export function recordVisit(path: string): void {
  void recordVisitFn({data: {path}}).catch(() => {})
}

// Both reads fall back to "no usage yet" when the server answers with an error, so a failure only
// loses the nav order or the Recent group, never the page.
export async function fetchSectionScores(): Promise<Record<string, number>> {
  return getSectionScoresFn().catch(() => ({}))
}

export async function fetchRecents(): Promise<RecentEntity[]> {
  return getRecentsFn().catch(() => [])
}

export interface PageEntity {
  entityType: string
  typeLabel: string
  label: string
}

// The record a page shows, for the top bar. A failure only costs the bar its record name.
export async function fetchPageEntity(path: string): Promise<PageEntity | null> {
  return getPageEntityFn({data: {path}}).catch(() => null)
}
