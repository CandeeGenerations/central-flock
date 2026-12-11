import {useSelector} from '@tanstack/react-form'

import {type WatchableForm, valuesDiffer} from './form-watch'
import {type UnsavedChangesBlocker, useUnsavedChanges} from './use-unsaved-changes'

/**
 * useUnsavedChanges for a TanStack Form: the page is held while the values differ from `saved`, the
 * copy the server has (pass the same shape as the form's values, built from the query data). After a
 * save the refetch updates `saved`; reseed the form with `form.reset(saved)` so it matches. Render
 * `<UnsavedChangesDialog blocker={blocker}>`.
 */
export function useFormUnsavedChanges<T>(
  form: WatchableForm<T>,
  saved: T,
): {dirty: boolean; blocker: UnsavedChangesBlocker} {
  // A boolean selector: the page re-renders when dirty flips, not on every keystroke.
  const dirty = useSelector(form.store, (s) => valuesDiffer(s.values, saved))
  const blocker = useUnsavedChanges(dirty)
  return {dirty, blocker}
}
