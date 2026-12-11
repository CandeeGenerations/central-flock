import {findActiveGroup} from '@/lib/nav-config'
import {usageQueries} from '@/lib/queries/usage'
import {isRecordPath} from '@/lib/record-path'
import {useQueries} from '@tanstack/react-query'
import {useLocation, useRouter} from '@tanstack/react-router'
import {useMemo} from 'react'

// Every page under src/routes/_app/ names itself with `staticData: {pageName}` (docs/conventions/routes.md).
// The shell's top bar builds its trail from them, and a Pin starts with the page's own as its label
// (CONTEXT.md → Pin).
declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** What the top bar calls this page, such as "Contacts" or "Document Settings · Nursery". */
    pageName?: string
    /** Names for the page when a search param is set, first match wins: `{editMessageId: 'Edit Scheduled Message'}`. */
    searchPageNames?: Record<string, string>
    /** False where a record's own page keeps its pageName instead of the record's label ("Message Detail"). */
    namedByRecord?: false
  }
}

export interface Crumb {
  label: string
  /** Where the crumb goes. Null for the current page and for a nav group, which has no page of its own. */
  href: string | null
}

export interface PageName {
  /** The page's name: the record it shows ("Pastor Smith") where it shows one, else the route's pageName. */
  name: string
  /** The trail for the top bar, ending with the page: nav group, then each page up the path. */
  crumbs: Crumb[]
}

/** Each path the current one sits under, and itself: /people/5/edit → /people, /people/5, /people/5/edit. */
function pathPrefixes(pathname: string): string[] {
  const segments = pathname.split('/').filter(Boolean)
  if (segments.length === 0) return ['/']
  return segments.map((_, i) => '/' + segments.slice(0, i + 1).join('/'))
}

/** The current page's name and its trail down the route tree. */
export function usePageName(): PageName {
  const pathname = useLocation({select: (l) => l.pathname})
  const search = useLocation({select: (l) => l.search}) as Record<string, unknown>
  return usePathName(pathname, search)
}

/** A page's name and trail by its path, for the current page or any other (a Pin's). */
export function usePathName(pathname: string, search: Record<string, unknown> = {}): PageName {
  const router = useRouter()

  // The deepest pageName for each path on the way down. A path with no page of its own (/schedules,
  // which only the not-found route matches) drops out.
  const steps = useMemo(
    () =>
      pathPrefixes(pathname).flatMap((path) => {
        const matches = router.matchRoutes(path)
        if (matches.at(-1)?.routeId === '/_app/$') return []
        const named = [...matches].reverse().find((m) => m.staticData?.pageName)?.staticData
        if (!named?.pageName) return []
        // Only the page itself reads the search params: its ancestors are links without them.
        const bySearch =
          path === pathname
            ? Object.entries(named.searchPageNames ?? {}).find(([key]) => search[key] != null)?.[1]
            : undefined
        const byRecord = isRecordPath(path) && named.namedByRecord !== false
        return [{path, pageName: bySearch ?? named.pageName, byRecord}]
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- search changes identity on every render
    [pathname, router, JSON.stringify(search)],
  )

  // A record's own page (/people/42) is named by the record; the server resolves its label.
  const entities = useQueries({
    queries: steps.map((s) => ({...usageQueries.pageEntity(s.path), enabled: s.byRecord})),
  })

  const crumbs: Crumb[] = []
  const group = pathname === '/' ? null : findActiveGroup(pathname)?.label
  if (group) crumbs.push({label: group, href: null})
  steps.forEach((step, i) => {
    const entity = step.byRecord ? entities[i]?.data?.label : null
    // "Settings · Sign-in" under "Settings" reads "Settings / Sign-in"; "Nursery Defaults" under
    // "Nursery" reads "Nursery / Defaults".
    const parts = entity ? [entity] : step.pageName.split(' · ')
    for (const part of parts) {
      // "Document Settings · Nursery Defaults" under "Document Settings / Nursery" adds only "Defaults".
      if (!entity && crumbs.some((c) => c.label === part)) continue
      const previous = crumbs.at(-1)?.label
      const label = !entity && previous && part.startsWith(previous + ' ') ? part.slice(previous.length + 1) : part
      crumbs.push({label, href: step.path})
    }
  })
  if (crumbs.length === 0) crumbs.push({label: 'Central Flock', href: null})
  else crumbs[crumbs.length - 1] = {...crumbs[crumbs.length - 1], href: null}

  const last = steps.at(-1)
  const lastEntity = last?.byRecord ? entities.at(-1)?.data?.label : null
  // A path the router doesn't know keeps its last known step's name only if it is that page.
  const name = last?.path === pathname ? lastEntity || last.pageName : 'Central Flock'
  return {name, crumbs}
}
