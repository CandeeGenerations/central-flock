import * as Sentry from '@sentry/node'
import {isNotFound, isRedirect} from '@tanstack/react-router'
import {getCookie, setResponseStatus} from '@tanstack/react-start/server'

import {parseErrorMessage} from '../lib/error-message.js'
import {HttpError} from '../lib/http-error.js'
import {SandboxBlockedError} from '../lib/sandbox.js'
import {sessionTokenValid} from '../middleware/auth.js'

// The server half of the server-function middleware in src/start.ts (docs/conventions/server-functions.md).
// Loaded with a dynamic import from there, so it stays out of the client bundle and out of the
// build's prerender.

/**
 * Every server function needs a login, as every /api route behind requireAuth does: the session
 * cookie's JWT, or nothing when auth is off. A refusal answers 401, and the client's fetch
 * (src/lib/server-fn.ts) sends the browser to /login on it.
 */
export function assertLoggedIn(): void {
  if (sessionTokenValid(getCookie('token'))) return
  throw failWith(401, 'Unauthorized')
}

/**
 * What the client sees when a server function throws, matching asyncHandler for /api:
 * - a sandbox refusal keeps its message, answers 409 and stays out of Sentry;
 * - Start's own control flow (a Response, redirect or notFound) passes through untouched;
 * - anything else goes to Sentry and reaches the client as an Error carrying only the message
 *   (the inner message for an Anthropic SDK error), with a 500;
 * - an HttpError (a service's expected refusal: not found, invalid input) keeps its status and
 *   message and stays out of Sentry, as asyncHandler answers it.
 */
export function toClientError(error: unknown): unknown {
  if (error instanceof Response || isRedirect(error) || isNotFound(error)) return error
  if (error instanceof Error && CLIENT_ERROR in error) return error
  if (error instanceof SandboxBlockedError) return failWith(409, error.message)
  if (error instanceof HttpError) return failWith(error.status, error.message)
  Sentry.captureException(error)
  console.error('Unhandled server function error:', error)
  return failWith(500, parseErrorMessage(error))
}

const CLIENT_ERROR = Symbol('central-flock.server-fn-client-error')

// Start answers a failed server function with HTTP 200 and the serialized error unless something sets
// the response status, so set it: the client's fetch keys the /login redirect off the 401, and logs and
// traces show the real outcome. The client gets an Error with only this message.
function failWith(status: number, message: string): Error {
  setResponseStatus(status)
  return Object.assign(new Error(message), {[CLIENT_ERROR]: true})
}
