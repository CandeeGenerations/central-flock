import {useBlocker} from '@tanstack/react-router'
import {useEffect, useMemo} from 'react'

/** A page held by useUnsavedChanges: blocked until the dialog proceeds or resets. */
export type UnsavedChangesBlocker = {
  state: 'blocked' | 'unblocked'
  proceed: () => void
  reset: () => void
}

/**
 * Holds the page while edits are still only in local state. Two exits are
 * covered: an in-app navigation — sidebar, command palette, a Back button, the
 * browser's own Back — comes back as a blocker the caller renders a dialog for,
 * and a reload or tab close gets the browser's native "leave site?" prompt.
 *
 * TanStack Router's blocker, so it holds React Router's navigations too while
 * both exist (src/lib/react-router-bridge.tsx).
 */
export function useUnsavedChanges(dirty: boolean): UnsavedChangesBlocker {
  // Same-path navigations (a hash deep link into the page you are already on)
  // are not a way to lose work, so they pass through.
  const resolver = useBlocker({
    shouldBlockFn: ({current, next}) => dirty && current.pathname !== next.pathname,
    enableBeforeUnload: false,
    withResolver: true,
  })

  const blocker = useMemo<UnsavedChangesBlocker>(
    () =>
      resolver.status === 'blocked'
        ? {state: 'blocked', proceed: resolver.proceed, reset: resolver.reset}
        : {state: 'unblocked', proceed: () => {}, reset: () => {}},
    [resolver],
  )

  // A save that lands while the dialog is up clears the reason to hold the
  // page, so drop the block rather than leaving a stale dialog on screen.
  useEffect(() => {
    if (blocker.state === 'blocked' && !dirty) blocker.reset()
  }, [blocker, dirty])

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      // Older browsers still read returnValue; the string itself is ignored.
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  return blocker
}
