import {Resend} from 'resend'

import {SandboxBlockedError, isSandbox} from './sandbox.js'

// The one way Central Flock sends email (docs/conventions/outbound-calls.md), through Resend. Today it
// sends only Sign-in Codes (ADR 0046).
//
// - In a sandbox it sends only to the Owner (OWNER_EMAIL): staging keeps a login because it holds
//   real data, so its Owner must still get codes, but a copy must never email anyone else.
// - Replies go to EMAIL_REPLY_TO, else the Owner: a reply to a real person reads as less like spam
//   than one to an address nobody reads.
// - With no RESEND_API_KEY it logs the email instead (local development). Production can't get here
//   without a key: start-up refuses (server/lib/sign-in-config.ts).

export interface Email {
  to: string
  subject: string
  text: string
  /** Optional HTML body; `text` stays as the plain-text alternative. */
  html?: string
}

export type EmailOutcome = 'sent' | 'logged'

const DEFAULT_FROM = 'Central Flock <flock@candeegenerations.com>'

let client: Resend | null = null
let clientKey: string | undefined

function resend(apiKey: string): Resend {
  if (!client || clientKey !== apiKey) {
    client = new Resend(apiKey)
    clientKey = apiKey
  }
  return client
}

function sameAddress(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

function replyTo(): string | undefined {
  return process.env.EMAIL_REPLY_TO?.trim() || process.env.OWNER_EMAIL?.trim() || undefined
}

export async function sendEmail(email: Email): Promise<EmailOutcome> {
  const owner = process.env.OWNER_EMAIL
  if (isSandbox() && !(owner && sameAddress(email.to, owner))) {
    throw new SandboxBlockedError('email', `Email to anyone but the Owner`)
  }

  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.log(`email: no RESEND_API_KEY, not sending.\n  To: ${email.to}\n  Subject: ${email.subject}\n${email.text}`)
    return 'logged'
  }

  const {error} = await resend(apiKey).emails.send({
    from: process.env.RESEND_FROM || DEFAULT_FROM,
    to: email.to,
    subject: email.subject,
    text: email.text,
    ...(email.html ? {html: email.html} : {}),
    ...(replyTo() ? {replyTo: replyTo()!} : {}),
  })
  if (error) throw new Error(`Email could not be sent: ${error.message}`)
  return 'sent'
}
