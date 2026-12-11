/**
 * The few parts of a TanStack Form instance the form hooks need. Structural, so a form from
 * `useAppForm` fits without spelling out FormApi's generics, and a test can use a plain `FormApi`.
 *
 * Not `form.options`: the object `useAppForm` returns copies the options when it is created, so its
 * `options.defaultValues` goes stale after a `form.reset`. The hooks take the saved copy explicitly.
 */
export type WatchableForm<T> = {
  state: {values: T; isTouched: boolean}
  store: {
    get: () => {values: T; isTouched: boolean}
    subscribe: (listener: (state: {values: T}) => void) => {unsubscribe: () => void}
  }
}

/** Compared as JSON, the way the pages compared their working copies before Form. */
export function valuesDiffer<T>(a: T, b: T | null | undefined): boolean {
  return JSON.stringify(a) !== JSON.stringify(b)
}

/**
 * Calls `onEdit` once for each change the person makes to the values. Outside React: a subscription
 * on the form's store, so watching never re-renders. A `form.reset(...)` — reseeding from the server
 * copy, restoring a buffer, discarding — is not an edit and is skipped: a reset leaves the form
 * untouched, and every edit through a field or `setFieldValue` touches it.
 */
export function watchFormEdits<T>(form: WatchableForm<T>, onEdit: (values: T) => void): () => void {
  let lastValues = form.state.values
  const sub = form.store.subscribe(() => {
    const {values, isTouched} = form.state
    if (values === lastValues) return
    lastValues = values
    if (isTouched) onEdit(values)
  })
  return () => sub.unsubscribe()
}
