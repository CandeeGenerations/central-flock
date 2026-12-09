import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

import {sendEmail} from './email.js'
import {SandboxBlockedError} from './sandbox.js'

// The email client's sandbox rule (docs/conventions/outbound-calls.md): a copy emails only the Owner.

describe('sendEmail', () => {
  beforeEach(() => {
    vi.stubEnv('OWNER_EMAIL', 'Owner@Example.com')
    vi.stubEnv('RESEND_API_KEY', '')
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('refuses anyone but the Owner in a sandbox', async () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '1')
    await expect(sendEmail({to: 'member@example.com', subject: 's', text: 't'})).rejects.toBeInstanceOf(
      SandboxBlockedError,
    )
  })

  it('lets the Owner be emailed from a sandbox, matching the address loosely', async () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '1')
    await expect(sendEmail({to: ' owner@example.com', subject: 's', text: 't'})).resolves.toBe('logged')
  })

  it('logs instead of sending with no API key', async () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '')
    await expect(sendEmail({to: 'owner@example.com', subject: 'Code', text: '123456'})).resolves.toBe('logged')
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('123456'))
  })
})
