import * as Sentry from '@sentry/node'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import {HttpError} from '../lib/http-error.js'
import {passkeyOptions} from './auth.js'

vi.mock('@sentry/node', () => ({captureException: vi.fn()}))
vi.mock('../middleware/auth.js', () => ({
  authEnabled: () => true,
  sessionTokenValid: () => false,
  apiKeyValid: () => false,
}))
vi.mock('../services/sign-in.js', () => ({
  passkeySignInOptions: vi.fn(),
  relyingPartyFor: () => ({id: 'localhost', origin: 'http://localhost'}),
  sendSignInCode: vi.fn(),
  signSession: vi.fn(),
  verifyPasskeySignIn: vi.fn(),
  verifySignInCode: vi.fn(),
}))

const {passkeySignInOptions} = await import('../services/sign-in.js')
const request = () => new Request('http://localhost/api/auth/passkey/options', {method: 'POST'})

describe('sign-in routes', () => {
  beforeEach(() => vi.mocked(Sentry.captureException).mockClear())

  it('answers an HttpError with its status and does not report it', async () => {
    vi.mocked(passkeySignInOptions).mockRejectedValueOnce(new HttpError(429, 'Too many tries'))
    const res = await passkeyOptions(request())
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({error: 'Too many tries'})
    expect(Sentry.captureException).not.toHaveBeenCalled()
  })

  it('reports an unexpected error to Sentry and answers 500', async () => {
    const error = new Error('tsyringe requires a reflect polyfill')
    vi.mocked(passkeySignInOptions).mockRejectedValueOnce(error)
    const res = await passkeyOptions(request())
    expect(res.status).toBe(500)
    expect(Sentry.captureException).toHaveBeenCalledWith(error)
  })
})
