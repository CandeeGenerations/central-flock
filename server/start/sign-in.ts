import {appendResponseHeader, getRequest} from '@tanstack/react-start/server'

import {HttpError} from '../lib/http-error.js'
import {authEnabled} from '../lib/sign-in-config.js'
import {
  type PasskeySummary,
  bumpSessionGeneration,
  listPasskeys,
  passkeyRegistrationOptions,
  registerPasskey,
  relyingPartyFor,
  removePasskey,
  renamePasskey,
} from '../services/sign-in.js'
import {newSessionCookie, tokenCookie} from './auth.js'

// The signed-in half of sign-in (ADR 0046), behind the server functions in
// src/lib/server-fns/sign-in.functions.ts: they need the request (the relying party is its host) and
// sometimes set the session cookie.

function requireSignInOn(): void {
  if (!authEnabled()) throw new HttpError(409, 'Sign-in is off in this copy of Central Flock')
}

export interface SignInOverview {
  /** False in a copy with no login (a PR environment, local without OWNER_EMAIL). */
  signInOn: boolean
  passkeys: PasskeySummary[]
}

export function signInOverview(): SignInOverview {
  return {signInOn: authEnabled(), passkeys: listPasskeys()}
}

/** The options travel as JSON text: their types include buffers Start's serializer won't take. */
export async function startPasskeyRegistration(): Promise<{optionsJson: string; challengeToken: string}> {
  requireSignInOn()
  const {options, challengeToken} = await passkeyRegistrationOptions(relyingPartyFor(getRequest()))
  return {optionsJson: JSON.stringify(options), challengeToken}
}

export function finishPasskeyRegistration(input: {response: string; challengeToken: string}) {
  requireSignInOn()
  const request = getRequest()
  let response: Parameters<typeof registerPasskey>[1]['response']
  try {
    response = JSON.parse(input.response)
  } catch {
    throw new HttpError(400, "That passkey couldn't be added")
  }
  return registerPasskey(relyingPartyFor(request), {
    response,
    challengeToken: input.challengeToken,
    userAgent: request.headers.get('user-agent'),
  })
}

export function renameOwnPasskey(input: {id: string; name: string}) {
  return renamePasskey(input.id, input.name)
}

/**
 * Removes a Passkey and ends every other session, so a lost device is cut off at once. This browser
 * gets a fresh cookie, so the Owner stays signed in here.
 */
export function removeOwnPasskey(input: {id: string}): {success: true} {
  removePasskey(input.id)
  if (authEnabled()) appendResponseHeader('Set-Cookie', newSessionCookie())
  return {success: true}
}

/** Ends every session, this browser's included. */
export function signOutEverywhere(): {success: true} {
  requireSignInOn()
  bumpSessionGeneration()
  appendResponseHeader('Set-Cookie', tokenCookie('', null))
  return {success: true}
}
