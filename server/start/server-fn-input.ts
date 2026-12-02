import {HttpError} from '../lib/http-error.js'

// Input checks for server functions' .validator() (docs/conventions/server-functions.md). Loaded with a
// dynamic import from the validator, which Start strips from the client build, so this stays on the
// server. Each check is as strict as the Express route it replaces and no stricter: what Express
// accepted (and then turned into a 404, a 400 or a database error) passes through to the service,
// which answers it the same way. Only input Express could not have received fails here, with a 400.

/** A JSON object (not an array or null), as express.json() hands a route its body. */
export function objectInput(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new HttpError(400, 'Invalid input')
  }
  return data as Record<string, unknown>
}

/** An `:id` path parameter, which Express routes read as `Number(req.params.id)` (NaN → not found). */
export function idInput(data: unknown): {id: number} {
  return {id: Number(objectInput(data).id)}
}

/** An `:id` path parameter and a JSON body (PUT /api/<section>/:id). */
export function idWithBodyInput(data: unknown): {id: number; body: Record<string, unknown>} {
  const fields = objectInput(data)
  return {id: Number(fields.id), body: objectInput(fields.body)}
}

/**
 * A query string as Express parsed it for the route: only string values, and none when absent. The
 * client drops empty and undefined values first, as `buildQueryString` in src/lib/api.ts does.
 */
export function queryInput(data: unknown): Record<string, string> {
  if (data === undefined) return {}
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(objectInput(data))) {
    if (typeof value === 'string') query[key] = value
  }
  return query
}

/** An `:id` path parameter and its query string (GET /api/<section>/:id/<list>?...). */
export function idWithQueryInput(data: unknown): {id: number; query: Record<string, string>} {
  const fields = objectInput(data)
  return {id: Number(fields.id), query: queryInput(fields.query)}
}
