import * as Sentry from '@sentry/node'
import {getCookie} from '@tanstack/react-start/server'

import {parseErrorMessage} from '../lib/error-message.js'
import {HttpError} from '../lib/http-error.js'
import {sessionTokenValid} from '../middleware/auth.js'
import type {CsvExport} from '../services/people.js'
import {jsonResponse} from './webhooks.js'

// The Start side of the CSV downloads, GET /api/people/export and /api/groups/:id/export
// (src/routes/api/): file downloads stay URLs rather than server functions, behind the same login as
// /api. They answer as the Express routes did: the same status, Content-Type, Content-Disposition and
// body, and errors as asyncHandler answered them. Loaded with a dynamic import from the route files.

/**
 * The login check requireAuth ran for /api: the session cookie's JWT (nothing when auth is off).
 * Returns Express's 401, or null to go on. The x-api-key bypass isn't carried over (nothing uses it).
 */
export function loginRefusal(): Response | null {
  if (sessionTokenValid(getCookie('token'))) return null
  return jsonResponse({status: 401, body: {error: 'Unauthorized'}})
}

/** res.send() of the CSV text after setting Content-Type text/csv (Express adds the charset). */
export function csvResponse({filename, csv}: CsvExport): Response {
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}

/** Runs an export and answers as asyncHandler did when it throws. */
export async function runCsvExport(build: () => CsvExport | Promise<CsvExport>): Promise<Response> {
  try {
    return csvResponse(await build())
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse({status: error.status, body: {error: error.message}})
    Sentry.captureException(error)
    console.error('Unhandled route error:', error)
    return jsonResponse({status: 500, body: {error: parseErrorMessage(error)}})
  }
}
