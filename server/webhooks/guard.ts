import {MemoryStore, type Options} from 'express-rate-limit'
import {Buffer} from 'node:buffer'
import {createHash, timingSafeEqual} from 'node:crypto'

import {type WebhookResult, webhookResult} from './result.js'

// The two checks in front of every /webhooks/* route, transport-free so the Express middleware
// (server/middleware/require-internal-secret.ts) and the Start server routes (src/routes/webhooks/)
// apply the same rules. Order, as Express mounts them: rate limit, then the secret.

/**
 * cgen-api → Central Flock: the X-Internal-Secret header must match CENTRAL_FLOCK_INTERNAL_SECRET.
 * Once Central Flock is hosted off the Mac, /webhooks is reachable from the internet and this secret
 * is its only guard (ADR 0043), so the comparison is constant-time. Returns the refusal, or null.
 */
export function checkInternalSecret(provided: string | undefined): WebhookResult | null {
  const expected = process.env.CENTRAL_FLOCK_INTERNAL_SECRET
  if (!expected) return webhookResult(500, {error: 'internal secret not configured'})
  if (!secretMatches(provided, expected)) return webhookResult(401, {error: 'invalid internal secret'})
  return null
}

// Hashing first gives both sides the same length, which timingSafeEqual requires, without
// leaking the expected secret's length through an early return.
export function secretMatches(provided: string | undefined, expected: string): boolean {
  if (provided === undefined) return false
  const a = createHash('sha256').update(provided).digest()
  const b = createHash('sha256').update(expected).digest()
  return timingSafeEqual(a, b)
}

// The only caller is cgen-api, so every request shares one bucket rather than being keyed by IP
// (which behind Cloudflare and a host's proxy would be the proxy's address anyway). cgen-api
// limits its own routes to 60/min overall; this sits above that.
export const WEBHOOKS_RATE_LIMIT = {
  windowMs: 60_000,
  limit: 120,
  key: 'webhooks',
  message: {error: 'Too many webhook requests'},
} as const

export interface RateLimitOutcome {
  /** The 429 to answer with, or null to carry on. */
  refusal: WebhookResult | null
  /** Headers for the response either way, as express-rate-limit's `standardHeaders: 'draft-8'`. */
  headers: Array<[string, string]>
}

let store: MemoryStore | undefined

/**
 * Counts one webhook request against the shared bucket, the way express-rate-limit 8 does for the
 * Express side (fixed window, MemoryStore, draft-8 headers). Start's server routes use this; the
 * legacy Express app keeps its own limiter, and only one of the two serves /webhooks in a process.
 */
export async function hitWebhooksRateLimit(): Promise<RateLimitOutcome> {
  const {windowMs, limit, key, message} = WEBHOOKS_RATE_LIMIT
  if (!store) {
    store = new MemoryStore()
    store.init({windowMs} as Options)
  }
  const {totalHits, resetTime} = await store.increment(key)
  const remaining = Math.max(limit - totalHits, 0)
  const resetSeconds = resetTime ? Math.max(0, Math.ceil((resetTime.getTime() - Date.now()) / 1000)) : windowMs / 1000
  const name = `"${limit}-in-${windowMs / 60_000}min"`
  const headers: Array<[string, string]> = [
    ['RateLimit', `${name}; r=${remaining}; t=${resetSeconds}`],
    ['RateLimit-Policy', `${name}; q=${limit}; w=${windowMs / 1000}; pk=:${partitionKey(key)}:`],
  ]
  if (totalHits <= limit) return {refusal: null, headers}
  headers.push(['Retry-After', String(resetSeconds)])
  return {refusal: webhookResult(429, message), headers}
}

/** Test hook: start a fresh window. */
export function resetWebhooksRateLimitForTest(): void {
  store?.shutdown()
  store = undefined
}

// express-rate-limit's draft-8 partition key: the first 12 hex characters of the key's SHA-256, in base64.
function partitionKey(key: string): string {
  const hex = createHash('sha256').update(key).digest('hex').slice(0, 12)
  return Buffer.from(hex).toString('base64')
}
