import jwt from 'jsonwebtoken'

import {authEnabled} from '../lib/sign-in-config.js'
import {currentSessionGeneration} from '../services/sign-in.js'
import {secretMatches} from '../webhooks/guard.js'

export {authEnabled}

/**
 * The login check on the session cookie (the JWT the sign-in routes set as `token`). Always true when
 * auth is off (no OWNER_EMAIL or JWT_SECRET, which only a sandbox may run without). The JWT must carry
 * the current session generation: "Sign out everywhere" and removing a Passkey bump it, ending every
 * older session. Used by the server-function middleware (src/start.ts) and the server routes that
 * need a login (the CSV downloads).
 */
export function sessionTokenValid(token: unknown): boolean {
  if (!authEnabled()) return true
  if (!token || typeof token !== 'string') return false
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!)
    if (typeof payload !== 'object' || typeof payload.gen !== 'number') return false
    return payload.gen === currentSessionGeneration()
  } catch {
    return false
  }
}

/**
 * The X-API-Key header for tools outside the app (the devotion script on the Mac), checked against
 * API_KEY in constant time. Never true when API_KEY is unset.
 */
export function apiKeyValid(header: string | null | undefined): boolean {
  const apiKey = process.env.API_KEY
  if (!apiKey || !header) return false
  return secretMatches(header, apiKey)
}
