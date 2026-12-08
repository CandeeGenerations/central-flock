import {createMiddleware} from '@tanstack/react-start'

import type {CsvExport} from '../../../server/services/people'

// Shared by the server routes under /api that need a login (the leading `-` keeps this file out of
// the route tree): the CSV downloads, and the endpoints tools outside the app call with X-API-Key.
// Server code is imported inside the handlers, never at the top (server/start/api-routes.ts).

/** A session cookie or the X-API-Key header, as Express's requireAuth took for /api; else its 401. */
export const requireApiAccess = createMiddleware().server(async ({request, next}) => {
  const {apiAccessRefusal} = await import('../../../server/start/api-routes')
  return apiAccessRefusal(request) ?? next()
})

/** A GET handler that sends the export as a CSV download, as the Express route did. */
export function csvExportHandler(build: (params: Record<string, string>) => Promise<CsvExport>) {
  return async ({params}: {params: Record<string, string>}): Promise<Response> => {
    const {runCsvExport} = await import('../../../server/start/csv-exports')
    return runCsvExport(() => build(params))
  }
}

/** A handler that passes the JSON body to a service call and answers with its result, as asyncHandler did. */
export function jsonBodyHandler(run: (body: Record<string, unknown>) => Promise<unknown>) {
  return async ({request}: {request: Request}): Promise<Response> => {
    const {readJsonObject, runJsonRoute} = await import('../../../server/start/api-routes')
    const body = await readJsonObject(request)
    return runJsonRoute(() => run(body))
  }
}
