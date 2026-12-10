import {findActiveGroup} from '@/lib/nav-config'
import {usageQueries} from '@/lib/queries/usage'
import {isRecordPath} from '@/lib/record-path'
import {useQuery} from '@tanstack/react-query'
import {useLocation, useMatches} from '@tanstack/react-router'

// Every page under src/routes/_app/ names itself with `staticData: {pageName}` (docs/conventions/routes.md).
// The shell's top bar shows it, and a Pin starts with it as its label (CONTEXT.md → Pin).
declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** What the top bar calls this page, such as "Contacts" or "Document Settings · Nursery". */
    pageName?: string
  }
}

export interface PageName {
  /** The page's name: the record it shows ("Pastor Smith") where it shows one, else the route's pageName. */
  name: string
  /** The nav group the page sits in ("People"), shown before the name. Null outside the sidebar's groups. */
  context: string | null
}

/** The current page's name for the top bar, from the deepest route that declares one. */
export function usePageName(): PageName {
  const pathname = useLocation({select: (l) => l.pathname})
  const routeName = useMatches({
    select: (matches) => {
      for (let i = matches.length - 1; i >= 0; i--) {
        const name = matches[i].staticData.pageName
        if (name) return name
      }
      return null
    },
  })
  // A record's own page (/people/42) is named by the record; the server resolves its label.
  const isEntityPath = isRecordPath(pathname)
  const {data: entity} = useQuery({...usageQueries.pageEntity(pathname), enabled: isEntityPath})

  return {
    name: (isEntityPath && entity?.label) || routeName || 'Central Flock',
    context: pathname === '/' ? null : (findActiveGroup(pathname)?.label ?? null),
  }
}
