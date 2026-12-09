import {
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import {desc, eq, gt, lte, sql} from 'drizzle-orm'
import jwt from 'jsonwebtoken'
import crypto from 'node:crypto'

import {db, schema} from '../db/index.js'
import {sendEmail} from '../lib/email.js'
import {HttpError} from '../lib/http-error.js'
import {processState} from '../lib/process-state.js'
import {hitRateLimit, peekRateLimit} from '../lib/rate-limit.js'
import {maskEmail, ownerEmail} from '../lib/sign-in-config.js'

// How the Owner signs in (CONTEXT.md → Sign-in; ADR 0046; plans/passkey-sign-in.md): a Passkey, or a
// Sign-in Code emailed to OWNER_EMAIL. The HTTP side (cookies, routes) is server/start/auth.ts and
// src/lib/server-fns/sign-in.functions.ts.

const RP_NAME = 'Central Flock'
// The Owner's WebAuthn user handle. One Owner per instance, so it is fixed.
const OWNER_USER_ID = new TextEncoder().encode('central-flock-owner')

export const CODE_TTL_MS = 10 * 60_000
export const CODE_SEND_LIMIT = {windowMs: 15 * 60_000, limit: 3, key: 'sign-in-code-send'} as const
// Wrong code guesses, across every code and caller. Only wrong guesses count, so typing the right code
// is never refused until someone has guessed wrong this many times.
export const CODE_GUESS_LIMIT = {windowMs: 15 * 60_000, limit: 10, key: 'sign-in-code-wrong'} as const
// Failed passkey sign-ins. A passkey that verifies is never refused: a signature can't be guessed, so
// the count only slows a caller that keeps sending bad ones.
export const PASSKEY_FAILURE_LIMIT = {windowMs: 60_000, limit: 20, key: 'sign-in-passkey-failed'} as const
const CHALLENGE_TTL_S = 5 * 60

function secret(): string {
  const value = process.env.JWT_SECRET
  if (!value) throw new HttpError(409, 'Sign-in is not set up in this copy of Central Flock')
  return value
}

function limit({windowMs, limit, key}: {windowMs: number; limit: number; key: string}, message: string): void {
  if (hitRateLimit(key, windowMs).totalHits > limit) throw new HttpError(429, message)
}

// ---- Sessions ----

/** The session generation every valid session cookie must carry. */
export function currentSessionGeneration(): number {
  const row = db.select().from(schema.signInState).where(eq(schema.signInState.id, 1)).get()
  return row?.sessionGeneration ?? 0
}

/** Ends every session issued so far. Returns the new generation. */
export function bumpSessionGeneration(): number {
  const next = currentSessionGeneration() + 1
  db.insert(schema.signInState)
    .values({id: 1, sessionGeneration: next})
    .onConflictDoUpdate({target: schema.signInState.id, set: {sessionGeneration: next}})
    .run()
  return next
}

/** A session JWT for the current generation, lasting `maxAgeMs`. */
export function signSession(maxAgeMs: number): string {
  return jwt.sign({authenticated: true, gen: currentSessionGeneration()}, secret(), {
    expiresIn: Math.floor(maxAgeMs / 1000),
  })
}

// ---- The relying party ----

export interface RelyingParty {
  rpID: string
  origin: string
}

/**
 * Passkeys are bound to the domain they were made on. Each church runs its own instance on its own
 * domain, so the relying party is whatever host this request came to (behind Railway's proxy, the
 * forwarded one). The browser enforces the binding: a passkey only ever answers its own domain.
 */
export function relyingPartyFor(request: Request): RelyingParty {
  const url = new URL(request.url)
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host).split(',')[0].trim()
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim()
  const proto = forwardedProto || url.protocol.replace(':', '')
  return {rpID: host.replace(/:\d+$/, ''), origin: `${proto}://${host}`}
}

// ---- Challenges ----
// A WebAuthn ceremony's challenge travels as a short-lived token signed with JWT_SECRET, handed out
// with the options and sent back with the response. Each is good once.

type Purpose = 'register' | 'authenticate'

const usedChallenges = processState('sign-in-used-challenges', () => new Map<string, number>())

function challengeToken(challenge: string, purpose: Purpose): string {
  return jwt.sign({ch: challenge, p: purpose}, secret(), {expiresIn: CHALLENGE_TTL_S})
}

function redeemChallenge(token: unknown, purpose: Purpose, now = Date.now()): string {
  if (typeof token !== 'string') throw new HttpError(400, 'That sign-in attempt has expired. Try again.')
  let payload: jwt.JwtPayload
  try {
    payload = jwt.verify(token, secret()) as jwt.JwtPayload
  } catch {
    throw new HttpError(400, 'That sign-in attempt has expired. Try again.')
  }
  const challenge = payload.ch
  if (payload.p !== purpose || typeof challenge !== 'string') {
    throw new HttpError(400, 'That sign-in attempt has expired. Try again.')
  }
  for (const [used, expires] of usedChallenges) if (expires <= now) usedChallenges.delete(used)
  if (usedChallenges.has(challenge)) throw new HttpError(400, 'That sign-in attempt has expired. Try again.')
  usedChallenges.set(challenge, now + CHALLENGE_TTL_S * 1000)
  return challenge
}

// ---- Passkeys ----

export interface PasskeySummary {
  id: string
  name: string
  createdAt: string
  lastUsedAt: string | null
}

export function listPasskeys(): PasskeySummary[] {
  return db
    .select({
      id: schema.passkeys.id,
      name: schema.passkeys.name,
      createdAt: schema.passkeys.createdAt,
      lastUsedAt: schema.passkeys.lastUsedAt,
    })
    .from(schema.passkeys)
    .orderBy(desc(schema.passkeys.createdAt))
    .all()
}

// Passkey providers by AAGUID (from the community list, passkeydeveloper/passkey-authenticator-aaguids).
// One that isn't here, or reports all zeros, is named from the browser instead.
const PROVIDERS: Record<string, string> = {
  'fbfc3007-154e-4ecc-8c0b-6e020557d7bd': 'iCloud Keychain',
  'dd4ec289-e01d-41c9-bb89-70fa845d4bf2': 'iCloud Keychain',
  'd548826e-79b4-db40-a3d8-11116f7e8349': 'Bitwarden',
  'bada5566-a7aa-401f-bd96-45619a55120d': '1Password',
  'ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4': 'Google Password Manager',
  'adce0002-35bc-c60a-648b-0b25f1f05503': 'Chrome on Mac',
  '08987058-cadc-4b81-b6e1-30de50dcbe96': 'Windows Hello',
  '9ddd1817-af5a-4672-a2b9-3e3dd95000a9': 'Windows Hello',
  '6028b017-b1d4-4c02-b4b3-afcdafc96bb2': 'Windows Hello',
}

/** A starting name for a new Passkey: its provider, or the browser and device it was made on. */
export function passkeyName(aaguid: string | undefined, userAgent: string | null | undefined): string {
  const provider = aaguid ? PROVIDERS[aaguid.toLowerCase()] : undefined
  if (provider) return provider
  const ua = userAgent ?? ''
  const device = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Macintosh|Mac OS X/.test(ua)
          ? 'Mac'
          : /Windows/.test(ua)
            ? 'Windows'
            : null
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : null
  if (device && browser) return `${browser} on ${device}`
  return device ?? browser ?? 'Passkey'
}

export async function passkeyRegistrationOptions(
  rp: RelyingParty,
): Promise<{options: PublicKeyCredentialCreationOptionsJSON; challengeToken: string}> {
  const owner = ownerEmail() ?? 'owner'
  const existing = db
    .select({id: schema.passkeys.id, transports: schema.passkeys.transports})
    .from(schema.passkeys)
    .all()
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: rp.rpID,
    userName: owner,
    userDisplayName: owner,
    userID: OWNER_USER_ID,
    attestationType: 'none',
    // An authenticator that already holds one of the Owner's Passkeys isn't offered a second.
    excludeCredentials: existing.map((p) => ({id: p.id, transports: parseTransports(p.transports)})),
    authenticatorSelection: {residentKey: 'required', userVerification: 'required'},
  })
  return {options, challengeToken: challengeToken(options.challenge, 'register')}
}

export async function registerPasskey(
  rp: RelyingParty,
  input: {response: RegistrationResponseJSON; challengeToken: string; userAgent?: string | null},
): Promise<PasskeySummary> {
  const expectedChallenge = redeemChallenge(input.challengeToken, 'register')
  let verification
  try {
    verification = await verifyRegistrationResponse({
      response: input.response,
      expectedChallenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      requireUserVerification: true,
    })
  } catch (error) {
    throw new HttpError(400, `That passkey couldn't be added: ${error instanceof Error ? error.message : 'unknown'}`)
  }
  if (!verification.verified) throw new HttpError(400, "That passkey couldn't be added")
  const {credential, aaguid} = verification.registrationInfo

  const name = passkeyName(aaguid, input.userAgent)
  db.insert(schema.passkeys)
    .values({
      id: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString('base64url'),
      counter: credential.counter,
      transports: credential.transports ? JSON.stringify(credential.transports) : null,
      aaguid,
      name,
    })
    .onConflictDoNothing()
    .run()
  const row = db.select().from(schema.passkeys).where(eq(schema.passkeys.id, credential.id)).get()
  if (!row) throw new HttpError(500, "That passkey couldn't be saved")
  return {id: row.id, name: row.name, createdAt: row.createdAt, lastUsedAt: row.lastUsedAt}
}

export async function passkeySignInOptions(
  rp: RelyingParty,
): Promise<{options: PublicKeyCredentialRequestOptionsJSON; challengeToken: string}> {
  // No allowCredentials: the authenticator offers whichever of the Owner's (discoverable) Passkeys it
  // holds, so the page never says which ones exist.
  const options = await generateAuthenticationOptions({rpID: rp.rpID, userVerification: 'required'})
  return {options, challengeToken: challengeToken(options.challenge, 'authenticate')}
}

/** Checks a Passkey sign-in: it must be one of the Owner's and verify. Throws otherwise. */
export async function verifyPasskeySignIn(
  rp: RelyingParty,
  input: {response: AuthenticationResponseJSON; challengeToken: string},
): Promise<void> {
  try {
    await checkPasskeySignIn(rp, input)
  } catch (error) {
    const {windowMs, limit, key} = PASSKEY_FAILURE_LIMIT
    if (hitRateLimit(key, windowMs).totalHits > limit) {
      throw new HttpError(429, 'Too many sign-in attempts. Please try again in a minute.')
    }
    throw error
  }
}

async function checkPasskeySignIn(
  rp: RelyingParty,
  input: {response: AuthenticationResponseJSON; challengeToken: string},
): Promise<void> {
  const expectedChallenge = redeemChallenge(input.challengeToken, 'authenticate')
  const id = input.response?.id
  const row = typeof id === 'string' ? db.select().from(schema.passkeys).where(eq(schema.passkeys.id, id)).get() : null
  if (!row) throw new HttpError(401, "That passkey isn't registered here. Sign in with a code instead.")

  let verification
  try {
    verification = await verifyAuthenticationResponse({
      response: input.response,
      expectedChallenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      credential: {
        id: row.id,
        publicKey: new Uint8Array(Buffer.from(row.publicKey, 'base64url')),
        counter: row.counter,
        transports: parseTransports(row.transports),
      },
      requireUserVerification: true,
    })
  } catch {
    throw new HttpError(401, "That passkey couldn't be verified")
  }
  if (!verification.verified) throw new HttpError(401, "That passkey couldn't be verified")

  db.update(schema.passkeys)
    .set({counter: verification.authenticationInfo.newCounter, lastUsedAt: sql`(datetime('now'))`})
    .where(eq(schema.passkeys.id, row.id))
    .run()
}

export function renamePasskey(id: string, name: string): PasskeySummary {
  const trimmed = name.trim().slice(0, 60)
  if (!trimmed) throw new HttpError(400, 'A passkey needs a name')
  const row = db.update(schema.passkeys).set({name: trimmed}).where(eq(schema.passkeys.id, id)).returning().get()
  if (!row) throw new HttpError(404, 'Passkey not found')
  return {id: row.id, name: row.name, createdAt: row.createdAt, lastUsedAt: row.lastUsedAt}
}

/** Removes a Passkey and ends every session, so a lost device is cut off at once. */
export function removePasskey(id: string): void {
  const removed = db.delete(schema.passkeys).where(eq(schema.passkeys.id, id)).returning().get()
  if (!removed) throw new HttpError(404, 'Passkey not found')
  bumpSessionGeneration()
}

function parseTransports(raw: string | null): string[] | undefined {
  if (!raw) return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : undefined
  } catch {
    return undefined
  }
}

// ---- Sign-in Codes ----

function hashCode(code: string): string {
  return crypto.createHmac('sha256', secret()).update(code).digest('hex')
}

/**
 * Emails a fresh Sign-in Code to the Owner. Earlier unexpired codes keep working, so a stranger asking
 * for codes can't cancel the one the Owner is typing. Returns the masked address.
 */
export async function sendSignInCode(now = Date.now()): Promise<{sentTo: string}> {
  const to = ownerEmail()
  if (!to) throw new HttpError(409, 'Sign-in is not set up in this copy of Central Flock')
  limit(CODE_SEND_LIMIT, 'Too many codes sent. Please wait a few minutes and try again.')

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0')
  db.delete(schema.signInCodes).where(lte(schema.signInCodes.expiresAt, now)).run()
  db.insert(schema.signInCodes)
    .values({codeHash: hashCode(code), expiresAt: now + CODE_TTL_MS})
    .run()

  await sendEmail({
    to,
    subject: `Your Central Flock sign-in code: ${code}`,
    text:
      `Your Central Flock sign-in code is ${code}\n\n` +
      `It works once, for the next 10 minutes. If you didn't ask for it, you can ignore this email: ` +
      `nobody can sign in without the code.`,
  })
  return {sentTo: maskEmail(to)}
}

/**
 * Checks a Sign-in Code against every unexpired one. A right code ends them all. Wrong guesses never
 * use a code up; after ten wrong guesses in 15 minutes, from anyone, codes are refused until the
 * window passes (a Passkey still works).
 */
export function verifySignInCode(input: unknown, now = Date.now()): void {
  const code = typeof input === 'string' ? input.replace(/\D/g, '') : ''
  if (code.length !== 6) throw new HttpError(400, 'Enter the 6-digit code from the email')

  const {windowMs, limit: guessLimit, key} = CODE_GUESS_LIMIT
  const tooMany = 'Too many wrong codes. Please wait 15 minutes, or sign in with a passkey.'
  if (peekRateLimit(key, now) >= guessLimit) throw new HttpError(429, tooMany)

  const live = db.select().from(schema.signInCodes).where(gt(schema.signInCodes.expiresAt, now)).all()
  if (live.length === 0) throw new HttpError(400, 'That code has expired. Send a new one.')

  const given = Buffer.from(hashCode(code), 'hex')
  const match = live.some((row) => {
    const stored = Buffer.from(row.codeHash, 'hex')
    return given.length === stored.length && crypto.timingSafeEqual(given, stored)
  })
  if (match) {
    db.delete(schema.signInCodes).run()
    return
  }

  if (hitRateLimit(key, windowMs, now).totalHits >= guessLimit) throw new HttpError(429, tooMany)
  throw new HttpError(401, "That code isn't right. Check the email and try again.")
}
