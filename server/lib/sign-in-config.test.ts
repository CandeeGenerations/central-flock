import {describe, expect, it} from 'vitest'

import {assertSignInConfigured, maskEmail, missingSignInConfig} from './sign-in-config.js'

const full = {OWNER_EMAIL: 'owner@example.com', JWT_SECRET: 's', RESEND_API_KEY: 'k', NODE_ENV: 'production'}

describe('assertSignInConfigured (fail closed, ADR 0046)', () => {
  it('starts with every sign-in setting', () => {
    expect(() => assertSignInConfigured(full, false)).not.toThrow()
  })

  it('refuses to start in production without one, naming it', () => {
    expect(() => assertSignInConfigured({...full, RESEND_API_KEY: ''}, false)).toThrow(/RESEND_API_KEY/)
    expect(() => assertSignInConfigured({NODE_ENV: 'production'}, false)).toThrow(
      /OWNER_EMAIL, JWT_SECRET, RESEND_API_KEY/,
    )
  })

  it('refuses when NODE_ENV is unset, as a bare `pnpm start` runs', () => {
    expect(() => assertSignInConfigured({}, false)).toThrow(/not configured/)
  })

  it('lets a sandbox and local development run without a login', () => {
    expect(() => assertSignInConfigured({NODE_ENV: 'production'}, true)).not.toThrow()
    expect(() => assertSignInConfigured({NODE_ENV: 'development'}, false)).not.toThrow()
  })

  it('lists what is missing', () => {
    expect(missingSignInConfig({OWNER_EMAIL: ' ', JWT_SECRET: 's'})).toEqual(['OWNER_EMAIL', 'RESEND_API_KEY'])
  })
})

describe('maskEmail', () => {
  it('keeps the first letters and the top-level domain', () => {
    expect(maskEmail('tyler@gmail.com')).toBe('t•••@g•••.com')
    expect(maskEmail('pastor@church.org')).toBe('p•••@c•••.org')
    expect(maskEmail('nope')).toBe('•••')
  })
})
