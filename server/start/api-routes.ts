import * as Sentry from '@sentry/node'
import {getCookie} from '@tanstack/react-start/server'

import {parseErrorMessage} from '../lib/error-message.js'
import {HttpError} from '../lib/http-error.js'
import {SandboxBlockedError} from '../lib/sandbox.js'
import {apiKeyValid, sessionTokenValid} from '../middleware/auth.js'
import {jsonResponse} from './webhooks.js'

// The server half of the server routes under /api that need a login (src/routes/api/-api-route.ts):
// the CSV downloads and the endpoints tools outside the app call by URL, such as the devotion script
// on the Mac. Loaded with a dynamic import from the route files.

/**
 * The check Express's requireAuth ran for /api: a session cookie (the app in a browser) or the
 * X-API-Key header (a tool outside the app); nothing when auth is off. Returns the 401, or null.
 */
export function apiAccessRefusal(request: Request): Response | null {
  if (sessionTokenValid(getCookie('token'))) return null
  if (apiKeyValid(request.headers.get('x-api-key'))) return null
  return jsonResponse({status: 401, body: {error: 'Unauthorized'}})
}

/** An error as asyncHandler answered it: an HttpError's status, a sandbox refusal's 409, else a reported 500. */
export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return jsonResponse({status: error.status, body: {error: error.message, ...error.extra}})
  }
  if (error instanceof SandboxBlockedError) return jsonResponse({status: 409, body: {error: error.message}})
  Sentry.captureException(error)
  console.error('Unhandled route error:', error)
  return jsonResponse({status: 500, body: {error: parseErrorMessage(error)}})
}

/** The JSON body as express.json() gave it to a route: {} when there is none or it isn't JSON. */
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Runs a service call and answers with its result as JSON, or with its error. */
export async function runJsonRoute(run: () => unknown): Promise<Response> {
  try {
    return jsonResponse({status: 200, body: await run()})
  } catch (error) {
    return errorResponse(error)
  }
}
