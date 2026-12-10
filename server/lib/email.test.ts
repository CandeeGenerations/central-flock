import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

import {sendEmail} from './email.js'
import {SandboxBlockedError} from './sandbox.js'

const sent = vi.hoisted(() => [] as Array<Record<string, unknown>>)
vi.mock('resend', () => ({
  Resend: class {
    emails = {
      send: async (payload: Record<string, unknown>) => {
        sent.push(payload)
        return {error: null}
      },
    }
  },
}))

// The email client's sandbox rule (docs/conventions/outbound-calls.md): a copy emails only the Owner.

describe('sendEmail', () => {
  beforeEach(() => {
    vi.stubEnv('OWNER_EMAIL', 'Owner@Example.com')
    vi.stubEnv('RESEND_API_KEY', '')
    vi.stubEnv('EMAIL_REPLY_TO', '')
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

  it('sends the HTML body with the text one, replying to the Owner', async () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '')
    vi.stubEnv('RESEND_API_KEY', 're_test')
    sent.length = 0
    await expect(sendEmail({to: 'owner@example.com', subject: 's', text: 't', html: '<p>h</p>'})).resolves.toBe('sent')
    expect(sent[0]).toMatchObject({text: 't', html: '<p>h</p>', replyTo: 'Owner@Example.com'})
  })

  it('replies to EMAIL_REPLY_TO when it is set', async () => {
    vi.stubEnv('CENTRAL_FLOCK_SANDBOX', '')
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('EMAIL_REPLY_TO', 'office@example.org')
    sent.length = 0
    await sendEmail({to: 'owner@example.com', subject: 's', text: 't'})
    expect(sent[0]).toMatchObject({replyTo: 'office@example.org'})
    expect(sent[0]).not.toHaveProperty('html')
  })
})
