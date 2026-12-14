import {useCollections} from '@/lib/collections'
import {usePageName} from '@/lib/page-name'
import {useLiveQuery} from '@tanstack/react-db'
import {useLocation, useMatches} from '@tanstack/react-router'
import {useCallback, useRef} from 'react'
import {toast} from 'sonner'

export interface PagePin {
  /** False on Home and the not-found page, which have nothing to pin. */
  canPin: boolean
  pinned: boolean
  toggle: () => void
}

/**
 * The current page's Pin (CONTEXT.md → Pin): whether it is pinned, and pinning or unpinning it. The Pin
 * keeps the exact address, search string included, and starts with the page's name as its label. The
 * toggle shows at once and rolls back if the server refuses.
 */
export function usePagePin(): PagePin {
  const {pins: pinsCollection} = useCollections()
  const {pathname, href} = useLocation({select: (l) => ({pathname: l.pathname, href: l.href.split('#')[0]})})
  const isNotFound = useMatches({select: (m) => m.some((match) => match.routeId === '/_app/$')})
  const {name} = usePageName()
  const {data: pins, isReady} = useLiveQuery({query: (q) => q.from({pin: pinsCollection})})
  const pin = pins.find((p) => p.path === href)
  // One toggle at a time: a second one before the first is saved would unpin a Pin the server
  // hasn't given an id yet.
  const saving = useRef(false)

  // Stable while the pin state holds, so the Cmd+K index only rebuilds when it changes.
  const toggle = useCallback(() => {
    if (saving.current) return
    saving.current = true
    const tx = pin
      ? pinsCollection.delete(pin.id)
      : pinsCollection.insert({
          // A stand-in until the server's copy, with its real id, replaces it.
          id: -Date.now(),
          path: href,
          label: name,
          position: Number.MAX_SAFE_INTEGER,
          createdAt: new Date().toISOString(),
        })
    tx.when('settled')
      .then(
        () => toast.success(pin ? 'Unpinned from Home' : 'Pinned to Home'),
        (err?: Error) => toast.error(err?.message ?? 'Pin failed'),
      )
      .finally(() => (saving.current = false))
  }, [pin, pinsCollection, href, name])

  return {canPin: pathname !== '/' && !isNotFound && isReady, pinned: !!pin, toggle}
}
