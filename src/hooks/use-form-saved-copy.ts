import {useSelector} from '@tanstack/react-form'
import {useEffect} from 'react'

import {type WatchableForm, valuesDiffer} from './form-watch'

/**
 * Keeps a Save-button form in step with the server's copy: the form is reseeded whenever `saved`
 * changes (a save's refetch, another tab), and the result says whether the values differ from it,
 * for enabling Save. Pass `saved` in the form's own value shape. For a page that should also hold
 * navigation while edits are unsaved, use useFormUnsavedChanges instead.
 */
export function useFormSavedCopy<T>(form: WatchableForm<T> & {reset: (values: T) => void}, saved: T): boolean {
  // Keyed by content, not identity: a refetch that brings the same values leaves edits alone.
  const key = JSON.stringify(saved)
  useEffect(() => {
    form.reset(JSON.parse(key) as T)
  }, [form, key])
  return useSelector(form.store, (s) => valuesDiffer(s.values, saved))
}
