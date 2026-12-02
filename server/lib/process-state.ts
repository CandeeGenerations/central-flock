// State that must exist once per process, not once per copy of a module.
//
// Under TanStack Start the server is two bundles in one Node process: Nitro's (the Express bridge for
// /api and the start-up hook's schedulers) and Start's SSR bundle (server functions and server
// routes). Each loads its own copy of every server module it imports, so a module-level `new Map()`
// exists twice: a send started by a server function would be invisible to the scheduler's copy, a
// cancel could miss it, and two sends could type into Messages at once. Keep such state here, on
// globalThis under a `Symbol.for` key, so every copy shares it. The legacy Express entry has one copy
// of everything, and this changes nothing there.
export function processState<T>(name: string, init: () => T): T {
  const key = Symbol.for(`central-flock.${name}`)
  const store = globalThis as unknown as Record<symbol, T | undefined>
  let value = store[key]
  if (value === undefined) {
    value = init()
    store[key] = value
  }
  return value
}
