import {clearUnsent, readUnsent, writeUnsent} from '@/lib/unsent-message'
import {Debouncer} from '@tanstack/react-pacer'
import {useCallback, useEffect, useState} from 'react'

import {type WatchableForm, watchFormEdits} from './form-watch'

const DEBOUNCE_MS = 500

type UnsentForm<T> = WatchableForm<T> & {
  reset: (values: T, opts?: {keepDefaultValues?: boolean}) => void
}

type Options<T> = {
  /** Scopes the buffer to what is being composed. See `unsentKey`. */
  key: string
  /**
   * The form as it was when it finished loading (the server copy, or the blank form); null until
   * then. Nothing is restored or written while it is null.
   */
  baseline: T | null
}

/**
 * The Unsent Message buffer (ADR 0035) for a TanStack Form; Compose uses it. It replaced
 * `useUnsentAutosave`.
 *
 * - Once `baseline` is set, a stored buffer that differs from it is restored into the form (so the
 *   form is dirty), and `restoredAt` says when it was captured.
 * - Edits are written to localStorage after a pause, outside React (a store subscription and a plain
 *   Pacer `Debouncer`), so typing never re-renders the page. Back at the baseline clears the buffer.
 * - Hiding the page (pagehide, visibilitychange) writes at once: iOS freezes a backgrounded app before
 *   a debounce fires.
 *
 * Don't reseed the form from a refetch while it holds edits; the next write would follow the reseed.
 */
export function useFormUnsentMessage<T>(form: UnsentForm<T>, {key, baseline}: Options<T>) {
  const [restored, setRestored] = useState<{key: string; baseline: string; at: number} | null>(null)

  // The baseline as JSON, so the effects below restart only when its content changes.
  const baselineJson = baseline === null ? null : JSON.stringify(baseline)

  const write = useCallback(() => {
    if (baselineJson === null) return
    if (JSON.stringify(form.state.values) !== baselineJson) writeUnsent(key, form.state.values)
    else clearUnsent(key)
  }, [form, key, baselineJson])

  // Restore once per buffer, when the form is ready for it. The setState is the result of reading an
  // outside store (localStorage) and resetting the form, not derived React state.
  useEffect(() => {
    if (baselineJson === null) return
    const stored = readUnsent<T>(key)
    if (!stored || JSON.stringify(stored.data) === baselineJson) return
    form.reset(stored.data, {keepDefaultValues: true})
    // oxlint-disable-next-line react/set-state-in-effect
    setRestored({key, baseline: baselineJson, at: stored.savedAt})
  }, [baselineJson, form, key])

  useEffect(() => {
    if (baselineJson === null) return
    const debouncer = new Debouncer(write, {wait: DEBOUNCE_MS})
    const stop = watchFormEdits(form, () => debouncer.maybeExecute())
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') write()
    }
    window.addEventListener('pagehide', write)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      stop()
      // Leaving cancels a pending write; pagehide and visibilitychange are what save on the way out.
      debouncer.cancel()
      window.removeEventListener('pagehide', write)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [baselineJson, form, write])

  /** Throw the restored edits away: back to the defaults, buffer cleared. */
  const discard = useCallback(() => {
    if (baseline !== null) form.reset(baseline)
    clearUnsent(key)
    setRestored(null)
  }, [baseline, form, key])

  /** End the restored state when the caller retires or blanks the form itself. */
  const dismiss = useCallback(() => setRestored(null), [])

  // A new baseline (a save that retires the buffer) ends the restored state, as a new key does.
  const current = restored?.key === key && restored.baseline === baselineJson
  return {restoredAt: current ? restored.at : null, discard, dismiss}
}
