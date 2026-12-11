import {useEffect} from 'react'

import {type WatchableForm, watchFormEdits} from './form-watch'
import {useAutosave} from './use-autosave'

/**
 * useAutosave fed by a TanStack Form: every edit to the values is scheduled as a save of the whole
 * values object (debounced; one save in flight; retries; flushes on leave). A `form.reset(...)` is
 * not an edit and is not saved. For a save that should go now — a committed pick rather
 * than typing — set the value, then call `flush()`.
 */
export function useFormAutosave<T>(
  form: WatchableForm<T>,
  opts: {save: (value: T) => Promise<unknown>; delayMs?: number; merge?: (older: T, newer: T) => T},
) {
  const autosave = useAutosave<T>(opts)
  const {schedule} = autosave
  useEffect(() => watchFormEdits(form, (values) => schedule(values)), [form, schedule])
  return autosave
}
