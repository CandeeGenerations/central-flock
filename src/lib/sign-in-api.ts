import {request} from '@/lib/api'
import {
  finishPasskeyRegistrationFn,
  getSignInOverviewFn,
  removePasskeyFn,
  renamePasskeyFn,
  signOutEverywhereFn,
  startPasskeyRegistrationFn,
} from '@/lib/server-fns/sign-in.functions'
import {browserSupportsWebAuthn, startAuthentication, startRegistration} from '@simplewebauthn/browser'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'

// Signing in (ADR 0046): a Passkey or an emailed Sign-in Code through the public /api/auth/* routes,
// and Settings → Sign-in's Passkey management through server functions.

export {browserSupportsWebAuthn}

export interface PasskeySummary {
  id: string
  name: string
  createdAt: string
  lastUsedAt: string | null
}

export interface SignInOverview {
  signInOn: boolean
  passkeys: PasskeySummary[]
}

/** The browser's cancel (or timeout) of a passkey prompt: not an error worth showing. */
export function isPasskeyCancel(error: unknown): boolean {
  return error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'AbortError')
}

/** Signs in with one of the Owner's Passkeys: Face ID, Touch ID or a password manager's prompt. */
export async function signInWithPasskey(): Promise<void> {
  const {options, challengeToken} = await request<{
    options: PublicKeyCredentialRequestOptionsJSON
    challengeToken: string
  }>('/auth/passkey/options', {method: 'POST'})
  const response = await startAuthentication({optionsJSON: options})
  await request<{success: boolean}>('/auth/passkey/verify', {
    method: 'POST',
    body: JSON.stringify({response, challengeToken}),
  })
}

/** Emails the Owner a Sign-in Code. Returns the masked address it went to. */
export function sendSignInCode(): Promise<{sentTo: string}> {
  return request<{sentTo: string}>('/auth/code/send', {method: 'POST'})
}

export function verifySignInCode(code: string): Promise<{success: boolean}> {
  return request<{success: boolean}>('/auth/code/verify', {method: 'POST', body: JSON.stringify({code})})
}

export function fetchSignInOverview(): Promise<SignInOverview> {
  return getSignInOverviewFn()
}

/** Registers a new Passkey for the Owner on this device (signed in). */
export async function addPasskey(): Promise<PasskeySummary> {
  const {optionsJson, challengeToken} = await startPasskeyRegistrationFn()
  const options = JSON.parse(optionsJson) as PublicKeyCredentialCreationOptionsJSON
  const response = await startRegistration({optionsJSON: options})
  return finishPasskeyRegistrationFn({data: {response: JSON.stringify(response), challengeToken}})
}

export function renamePasskey(id: string, name: string): Promise<PasskeySummary> {
  return renamePasskeyFn({data: {id, name}})
}

export function removePasskey(id: string): Promise<{success: true}> {
  return removePasskeyFn({data: {id}})
}

export function signOutEverywhere(): Promise<{success: true}> {
  return signOutEverywhereFn()
}

// "Use Face ID next time?" after a code sign-in: "Not now" holds for 30 days on this device.
const OFFER_DISMISSED_KEY = 'passkeyOfferDismissedAt'
const OFFER_QUIET_MS = 30 * 24 * 60 * 60 * 1000

export function passkeyOfferDismissedRecently(now = Date.now()): boolean {
  const at = Number(localStorage.getItem(OFFER_DISMISSED_KEY))
  return Number.isFinite(at) && at > 0 && now - at < OFFER_QUIET_MS
}

export function dismissPasskeyOffer(now = Date.now()): void {
  localStorage.setItem(OFFER_DISMISSED_KEY, String(now))
}
