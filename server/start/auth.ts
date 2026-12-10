import {getCookie} from '@tanstack/react-start/server'

import {HttpError} from '../lib/http-error.js'
import {SandboxBlockedError} from '../lib/sandbox.js'
import {maskEmail, ownerEmail} from '../lib/sign-in-config.js'
import {authEnabled, sessionTokenValid} from '../middleware/auth.js'
import {
  passkeySignInOptions,
  relyingPartyFor,
  sendSignInCode,
  signSession,
  verifyPasskeySignIn,
  verifySignInCode,
} from '../services/sign-in.js'
import {jsonResponse} from './webhooks.js'

// The public half of sign-in (ADR 0046): /api/auth/* server routes (src/routes/api/auth.*.ts), which
// the login page calls before there is a session. A Passkey or a Sign-in Code sets the `token` cookie.
// Adding, renaming and removing Passkeys need a session, so they are server functions
// (src/lib/server-fns/sign-in.functions.ts). Loaded with a dynamic import from the route files.

/** JWT_EXPIRY ('7d', '12h', '30m') in ms; anything else is 7 days. */
export function parseExpiry(expiry: string): number {
  const match = expiry.match(/^(\d+)(d|h|m)$/)
  if (!match) return 7 * 24 * 60 * 60 * 1000
  const value = parseInt(match[1], 10)
  const unit = match[2]
  if (unit === 'd') return value * 24 * 60 * 60 * 1000
  if (unit === 'h') return value * 60 * 60 * 1000
  return value * 60 * 1000
}

export function sessionMaxAge(): number {
  return parseExpiry(process.env.JWT_EXPIRY || '7d')
}

/** The session cookie's attributes; `null` clears it. */
export function tokenCookie(value: string, maxAgeMs: number | null): string {
  const parts = [`token=${value}`]
  if (maxAgeMs === null) {
    parts.push('Path=/', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT')
  } else {
    parts.push(
      `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
      'Path=/',
      `Expires=${new Date(Date.now() + maxAgeMs).toUTCString()}`,
    )
  }
  parts.push('HttpOnly')
  if (process.env.NODE_ENV !== 'development') parts.push('Secure')
  parts.push('SameSite=Strict')
  return parts.join('; ')
}

/** A fresh session cookie for the current session generation. */
export function newSessionCookie(): string {
  const maxAge = sessionMaxAge()
  return tokenCookie(signSession(maxAge), maxAge)
}

function withCookie(response: Response, cookie: string): Response {
  response.headers.append('Set-Cookie', cookie)
  return response
}

function signedIn(): Response {
  return withCookie(jsonResponse({status: 200, body: {success: true}}), newSessionCookie())
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json()
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Runs a sign-in step, answering its HttpError (or a sandbox refusal) as `{error}` with its status. */
async function answer(step: () => Promise<Response>): Promise<Response> {
  try {
    return await step()
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse({status: error.status, body: {error: error.message}})
    if (error instanceof SandboxBlockedError) return jsonResponse({status: 409, body: {error: error.message}})
    throw error
  }
}

function signInOff(): Response {
  return jsonResponse({status: 409, body: {error: 'Sign-in is off in this copy of Central Flock'}})
}

/** POST /api/auth/passkey/options: the challenge for a Passkey sign-in. */
export function passkeyOptions(request: Request): Promise<Response> {
  return answer(async () => {
    if (!authEnabled()) return signInOff()
    const result = await passkeySignInOptions(relyingPartyFor(request))
    return jsonResponse({status: 200, body: result})
  })
}

/** POST /api/auth/passkey/verify {response, challengeToken}: sets the cookie for one of the Owner's Passkeys. */
export function passkeyVerify(request: Request): Promise<Response> {
  return answer(async () => {
    if (!authEnabled()) return signInOff()
    const body = await readBody(request)
    await verifyPasskeySignIn(relyingPartyFor(request), {
      response: body.response as Parameters<typeof verifyPasskeySignIn>[1]['response'],
      challengeToken: body.challengeToken as string,
    })
    return signedIn()
  })
}

/** POST /api/auth/code/send: emails the Owner a Sign-in Code. */
export function codeSend(): Promise<Response> {
  return answer(async () => {
    if (!authEnabled()) return signInOff()
    return jsonResponse({status: 200, body: await sendSignInCode()})
  })
}

/** POST /api/auth/code/verify {code}: sets the cookie on the right code. */
export function codeVerify(request: Request): Promise<Response> {
  return answer(async () => {
    if (!authEnabled()) return signInOff()
    const body = await readBody(request)
    verifySignInCode(body.code)
    return signedIn()
  })
}

/** POST /api/auth/logout: clears the `token` cookie (this browser only). */
export function logout(): Response {
  return withCookie(jsonResponse({status: 200, body: {success: true}}), tokenCookie('', null))
}

/** GET /api/auth/status: whether a login is needed, whether this browser has one, and where codes go. */
export function authStatus(): Response {
  if (!authEnabled()) return jsonResponse({status: 200, body: {authRequired: false, authenticated: true}})
  const email = ownerEmail()
  return jsonResponse({
    status: 200,
    body: {
      authRequired: true,
      authenticated: sessionTokenValid(getCookie('token')),
      ownerEmailMasked: email ? maskEmail(email) : null,
    },
  })
}
