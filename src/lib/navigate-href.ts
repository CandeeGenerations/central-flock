import type {FileRoutesByTo} from '@/routeTree.gen'
import {useRouter} from '@tanstack/react-router'
import {useCallback} from 'react'

/** A path in the route tree without params, such as `/people` or `/schedules/settings/general`. */
export type AppPath = keyof FileRoutesByTo

/** Navigates to a URL known only at runtime, with its query string: `/people?add=1`. */
export type NavigateHref = (href: string) => Promise<void>

/**
 * For URLs built from data rather than code: Cmd+K results, the server's Recents and "Jump back
 * in" paths, the mobile FAB. TanStack Router parses the href against the route tree, so search
 * params go through the route's validateSearch as usual. A path known in code uses `Link` or
 * `navigate({to, params})` instead (docs/conventions/routes.md).
 */
export function useNavigateHref(): NavigateHref {
  const router = useRouter()
  return useCallback((href: string) => router.navigate({href}), [router])
}
