// Per-key serial lock. Refresh tokens are single-use (Canva rotates them), so two concurrent
// refreshes would burn the token and break the Connection — every refresh runs under this lock.
import {processState} from '../process-state.js'

// One per process (see process-state.ts), so every copy of this module shares the lock.
const tails = processState('mcp-client-locks', () => new Map<string, Promise<unknown>>())

export function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = tails.get(key) ?? Promise.resolve()
  const run = prev.then(fn, fn)
  const tail = run.catch(() => undefined)
  tails.set(key, tail)
  void tail.then(() => {
    if (tails.get(key) === tail) tails.delete(key)
  })
  return run
}
