import type {CsvExport} from '../services/people.js'
import {errorResponse} from './api-routes.js'

// The Start side of the CSV downloads, GET /api/people/export and /api/groups/:id/export
// (src/routes/api/): file downloads stay URLs rather than server functions, behind the same login as
// /api (server/start/api-routes.ts). They answer as the Express routes did: the same status, Content-Type, Content-Disposition and
// body, and errors as asyncHandler answered them. Loaded with a dynamic import from the route files.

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
    return errorResponse(error)
  }
}
