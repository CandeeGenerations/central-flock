import {clearUnsent, writeUnsent} from '@/lib/unsent-message'
import {Debouncer} from '@tanstack/react-pacer'
import {useCallback, useEffect, useRef, useState} from 'react'

const DEBOUNCE_MS = 500

type Options<T> = {
  /** Scopes the buffer to what is being composed. See `unsentKey`. */
  key: string
  /** The current form, serialized the same way every time. */
  snapshot: T
  /** The form as it was when it finished loading; null until then. */
  baseline: string | null
  /** False until the server copy (if any) has populated the form. */
  enabled: boolean
}

/**
 * Writes the compose form to localStorage as an Unsent Message.
 *
 * Deliberately holds no state: the snapshot lives in a ref and the debounce is a plain Pacer
 * `Debouncer` (not a hook), so typing never causes a re-render of the compose page.
 * `useDebouncedValue` cannot be used here — it re-renders on every debounce tick.
 *
 * Also flushes synchronously on pagehide/visibilitychange, which is the case that
 * actually matters: iOS freezes a backgrounded standalone app, so a pending debounce
 * timer never fires. `beforeunload` is not a substitute — it is unreliable on iOS.
 *
 * Restoring is done by the caller as a render-time adjustment, so that it sequences after
 * the server copy has populated the form. See docs/adr/0035-unsent-message-device-local.md.
 */
export function useUnsentAutosave<T>({key, snapshot, baseline, enabled}: Options<T>) {
  const latest = useRef({key, snapshot, baseline, enabled})

  const flush = useCallback(() => {
    const current = latest.current
    if (!current.enabled || current.baseline === null) return
    // Back at the baseline means there is nothing unsaved left to recover.
    if (JSON.stringify(current.snapshot) === current.baseline) clearUnsent(current.key)
    else writeUnsent(current.key, current.snapshot)
  }, [])

  // A non-reactive Debouncer: created once, it never touches React state.
  // flush reads the ref only when the debounce fires, never during render.
  // oxlint-disable-next-line react-hooks/refs
  const [debouncer] = useState(() => new Debouncer(flush, {wait: DEBOUNCE_MS}))

  // No dependency array: this runs after every commit, so each keystroke restarts the
  // debounce. It costs no state and no extra render.
  useEffect(() => {
    latest.current = {key, snapshot, baseline, enabled}
    if (!enabled || baseline === null) {
      debouncer.cancel()
      return
    }
    debouncer.maybeExecute()
  })

  // Leaving the page cancels a pending write, as the old per-commit timer's cleanup did; the
  // pagehide and visibilitychange flushes below are what save on the way out.
  useEffect(() => () => debouncer.cancel(), [debouncer])

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [flush])
}
