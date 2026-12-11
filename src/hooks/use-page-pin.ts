import {usePageName} from '@/lib/page-name'
import {addPin, removePin} from '@/lib/pins-api'
import {pinQueries} from '@/lib/queries/pins'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useLocation, useMatches} from '@tanstack/react-router'
import {useCallback} from 'react'
import {toast} from 'sonner'

export interface PagePin {
  /** False on Home and the not-found page, which have nothing to pin. */
  canPin: boolean
  pinned: boolean
  toggle: () => void
}

/**
 * The current page's Pin (CONTEXT.md → Pin): whether it is pinned, and pinning or unpinning it. The Pin
 * keeps the exact address, search string included, and starts with the page's name as its label.
 */
export function usePagePin(): PagePin {
  const qc = useQueryClient()
  const {pathname, href} = useLocation({select: (l) => ({pathname: l.pathname, href: l.href.split('#')[0]})})
  const isNotFound = useMatches({select: (m) => m.some((match) => match.routeId === '/_app/$')})
  const {name} = usePageName()
  const {data: pins} = useQuery(pinQueries.all())
  const pin = pins?.find((p) => p.path === href)

  const mutation = useMutation({
    mutationFn: async () => {
      if (pin) await removePin(pin.id)
      else await addPin(href, name)
    },
    onSuccess: () => toast.success(pin ? 'Unpinned from Home' : 'Pinned to Home'),
    onError: (err: Error) => toast.error(err.message),
    onSettled: () => qc.invalidateQueries({queryKey: queryKeys.pins}),
  })

  // Stable, so the Cmd+K index only rebuilds when the pin state changes.
  const {mutate, isPending} = mutation
  const toggle = useCallback(() => {
    if (!isPending) mutate()
  }, [isPending, mutate])

  return {canPin: pathname !== '/' && !isNotFound && pins !== undefined, pinned: !!pin, toggle}
}
