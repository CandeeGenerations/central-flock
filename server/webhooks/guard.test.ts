import {afterEach, beforeEach, describe, expect, it} from 'vitest'

import {checkInternalSecret, hitWebhooksRateLimit, resetWebhooksRateLimitForTest} from './guard.js'

// The Start server routes' guard. scripts/webhooks-replay.ts compares it with the Express app end to
// end; this covers what the replay can't toggle per request (an unset secret) and the 429.

describe('checkInternalSecret', () => {
  const original = process.env.CENTRAL_FLOCK_INTERNAL_SECRET
  afterEach(() => {
    if (original === undefined) delete process.env.CENTRAL_FLOCK_INTERNAL_SECRET
    else process.env.CENTRAL_FLOCK_INTERNAL_SECRET = original
  })

  it('passes the right secret', () => {
    process.env.CENTRAL_FLOCK_INTERNAL_SECRET = 'right'
    expect(checkInternalSecret('right')).toBeNull()
  })

  it('answers 401 for a wrong or missing secret', () => {
    process.env.CENTRAL_FLOCK_INTERNAL_SECRET = 'right'
    for (const provided of ['wrong', undefined]) {
      expect(checkInternalSecret(provided)).toEqual({status: 401, body: {error: 'invalid internal secret'}})
    }
  })

  it('answers 500 when no secret is configured', () => {
    delete process.env.CENTRAL_FLOCK_INTERNAL_SECRET
    expect(checkInternalSecret('anything')).toEqual({status: 500, body: {error: 'internal secret not configured'}})
  })
})

describe('hitWebhooksRateLimit', () => {
  beforeEach(() => resetWebhooksRateLimitForTest())
  afterEach(() => resetWebhooksRateLimitForTest())

  it("sends express-rate-limit's draft-8 headers", async () => {
    const {refusal, headers} = await hitWebhooksRateLimit()
    expect(refusal).toBeNull()
    expect(headers).toEqual([
      ['RateLimit', '"120-in-1min"; r=119; t=60'],
      // pk: the first 12 hex characters of sha256('webhooks'), base64-encoded.
      ['RateLimit-Policy', expect.stringMatching(/^"120-in-1min"; q=120; w=60; pk=:[A-Za-z0-9+/=]{16}:$/)],
    ])
  })

  it('refuses the 121st request in a window with 429 and Retry-After', async () => {
    for (let i = 0; i < 120; i++) expect((await hitWebhooksRateLimit()).refusal).toBeNull()
    const {refusal, headers} = await hitWebhooksRateLimit()
    expect(refusal).toEqual({status: 429, body: {error: 'Too many webhook requests'}})
    expect(headers[0]).toEqual(['RateLimit', '"120-in-1min"; r=0; t=60'])
    expect(headers[2]).toEqual(['Retry-After', '60'])
  })
})
