import {processState} from './process-state.js'

// A fixed-window request counter, the way express-rate-limit's MemoryStore counted before Express
// went: the first hit starts a window of `windowMs`, every hit in it counts, and the count starts
// again once the window has passed. Kept per process (process-state.ts), so every copy of a module
// that limits the same key shares one count.

interface Window {
  hits: number
  resetTime: number
}

const windows = processState('rate-limit-windows', () => new Map<string, Window>())

export interface RateLimitHit {
  /** Hits in the current window, this one included. */
  totalHits: number
  /** When the window ends (ms since the epoch). */
  resetTime: number
}

/** Counts one hit against `key` in a window of `windowMs`. */
export function hitRateLimit(key: string, windowMs: number, now = Date.now()): RateLimitHit {
  let window = windows.get(key)
  if (!window || window.resetTime <= now) {
    window = {hits: 0, resetTime: now + windowMs}
    windows.set(key, window)
  }
  window.hits += 1
  return {totalHits: window.hits, resetTime: window.resetTime}
}

/** Test hook: forget a key's window. */
export function resetRateLimit(key: string): void {
  windows.delete(key)
}
