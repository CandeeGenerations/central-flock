# Debouncing (TanStack Pacer)

Debounced values and debounced work use **TanStack Pacer** (`@tanstack/react-pacer`, beta, pinned to an
exact version). It replaced `use-debounced-value` and the hand-written timers in `autosave-queue` and
`use-unsent-message` in Phase 5 of [plans/tanstack-migration.md](../../plans/tanstack-migration.md).

## Use

- **A search box that filters a query:** `useDebouncedValue`, and use the debounced value in the query
  key. It returns a tuple.

  ```tsx
  // src/pages/people-page.tsx
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  ```

- **Work that must not re-render, or code outside React:** a plain `Debouncer`
  (`new Debouncer(fn, {wait})`, then `maybeExecute()`, `cancel()`, `flush()`). `AutosaveQueue`
  (`src/hooks/autosave-queue.ts`) debounces saves with one; `useFormUnsentMessage` runs one off the form's
  store, so typing in Compose never re-renders the page (ADR 0035).
- **Saving work:** `useAutosave` (`src/hooks/use-autosave.ts`), which keeps one save in flight, retries
  and flushes on leave. Don't build a new debounced save from Pacer directly.
- Import everything from `@tanstack/react-pacer`; it re-exports the core.
- The devtools panel ([devtools.md](./devtools.md)) has a Pacer tab.

## Don't

- Debounce with `setTimeout` / `clearTimeout` in an effect.
- Use `useDebouncedValue` where a re-render per tick matters (it holds state); use a `Debouncer`.
- Install `@tanstack/pacer` directly.

A timer that isn't a debounce, such as `AutosaveQueue`'s retry backoff or a toast delay, stays a plain
`setTimeout`. That is why no lint rule bans `setTimeout`; the `use-debounced-value` hook is deleted, so
importing it fails the type check.
