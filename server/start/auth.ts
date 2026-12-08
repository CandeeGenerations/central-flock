import {getCookie} from '@tanstack/react-start/server'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

import {hitRateLimit} from '../lib/rate-limit.js'
import {authEnabled, sessionTokenValid} from '../middleware/auth.js'
import {jsonResponse} from './webhooks.js'

// The Start side of /api/auth/{login,logout,status} (src/routes/api/auth.*.ts): public server routes,
// since the login page calls them before there is a session. They answer as the Express auth router
// did: the same statuses, JSON bodies, `token` cookie and 5-a-minute login limit. Loaded with a
// dynamic import from the route files.

const LOGIN_LIMIT = {windowMs: 60_000, limit: 5, key: 'auth-login'} as const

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

/** The session cookie's attributes, as Express's res.cookie / res.clearCookie wrote them. */
function tokenCookie(value: string, maxAgeMs: number | null): string {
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

function withCookie(response: Response, cookie: string): Response {
  response.headers.append('Set-Cookie', cookie)
  return response
}

/**
 * Counts one login attempt. express-rate-limit keyed it by req.ip, which behind Railway's proxy (no
 * `trust proxy`) was always the proxy, so it was one bucket for everyone; it still is. Returns the
 * 429 to answer with, or the draft-6 headers to add (`standardHeaders: true`).
 */
function hitLoginLimit(): {refusal: Response | null; headers: Array<[string, string]>} {
  const {windowMs, limit, key} = LOGIN_LIMIT
  const {totalHits, resetTime} = hitRateLimit(key, windowMs)
  const resetSeconds = Math.max(0, Math.ceil((resetTime - Date.now()) / 1000))
  const headers: Array<[string, string]> = [
    ['RateLimit-Policy', `${limit};w=${windowMs / 1000}`],
    ['RateLimit-Limit', String(limit)],
    ['RateLimit-Remaining', String(Math.max(limit - totalHits, 0))],
    ['RateLimit-Reset', String(resetSeconds)],
  ]
  if (totalHits <= limit) return {refusal: null, headers}
  headers.push(['Retry-After', String(resetSeconds)])
  const refusal = jsonResponse({status: 429, body: {error: 'Too many login attempts. Please try again later.'}})
  for (const [name, value] of headers) refusal.headers.set(name, value)
  return {refusal, headers}
}

async function readPassword(request: Request): Promise<unknown> {
  try {
    const body = (await request.json()) as {password?: unknown} | null
    return body?.password
  } catch {
    return undefined
  }
}

/** POST /api/auth/login {password}: sets the `token` cookie on the right password. */
export async function login(request: Request): Promise<Response> {
  const {refusal, headers} = hitLoginLimit()
  if (refusal) return refusal
  const response = await checkPassword(request)
  for (const [name, value] of headers) response.headers.set(name, value)
  return response
}

async function checkPassword(request: Request): Promise<Response> {
  if (!authEnabled) return jsonResponse({status: 200, body: {success: true}})

  const password = await readPassword(request)
  if (!password || typeof password !== 'string') {
    return jsonResponse({status: 400, body: {error: 'Password is required'}})
  }
  if (!(await bcrypt.compare(password, process.env.AUTH_PASSWORD_HASH!))) {
    return jsonResponse({status: 401, body: {error: 'Invalid password'}})
  }

  const maxAge = parseExpiry(process.env.JWT_EXPIRY || '7d')
  const token = jwt.sign({authenticated: true}, process.env.JWT_SECRET!, {expiresIn: Math.floor(maxAge / 1000)})
  return withCookie(jsonResponse({status: 200, body: {success: true}}), tokenCookie(token, maxAge))
}

/** POST /api/auth/logout: clears the `token` cookie. */
export function logout(): Response {
  return withCookie(jsonResponse({status: 200, body: {success: true}}), tokenCookie('', null))
}

/** GET /api/auth/status: whether a login is needed, and whether this browser has one. */
export function authStatus(): Response {
  if (!authEnabled) return jsonResponse({status: 200, body: {authRequired: false, authenticated: true}})
  return jsonResponse({status: 200, body: {authRequired: true, authenticated: sessionTokenValid(getCookie('token'))}})
}
