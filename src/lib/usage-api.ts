import {viaServerFn} from '@/lib/server-fn'
import {getRecentsFn, getSectionScoresFn, recordVisitFn} from '@/lib/server-fns/usage.functions'

export interface RecentEntity {
  path: string
  entityType: string
  typeLabel: string
  label: string
  score: number
}

// Fire-and-forget: log a navigation. Never throws into the UI.
export function recordVisit(path: string): void {
  void viaServerFn<unknown>(
    () => recordVisitFn({data: {path}}),
    () =>
      fetch('/api/usage/visit', {
        method: 'POST',
        credentials: 'include',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({path}),
      }),
  ).catch(() => {})
}

// Both reads fall back to "no usage yet" when the server answers with an error, so a failure only
// loses the nav order or the Recent group, never the page.
export async function fetchSectionScores(): Promise<Record<string, number>> {
  return viaServerFn(
    () => getSectionScoresFn().catch(() => ({})),
    async () => {
      const res = await fetch('/api/usage/sections', {credentials: 'include'})
      if (!res.ok) return {}
      return res.json()
    },
  )
}

export async function fetchRecents(): Promise<RecentEntity[]> {
  return viaServerFn(
    () => getRecentsFn().catch(() => []),
    async () => {
      const res = await fetch('/api/usage/recents', {credentials: 'include'})
      if (!res.ok) return []
      return res.json()
    },
  )
}
