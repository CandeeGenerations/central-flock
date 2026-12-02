import {createMiddleware} from '@tanstack/react-start'

import type {CsvExport} from '../../../server/services/people'

// Shared by the CSV download server routes under /api (the leading `-` keeps this file out of the
// route tree). Nitro sends only these paths to Start; the rest of /api is still the Express app
// (vite.start.config.ts). Server code is imported inside the handlers, never at the top.

/** The login check requireAuth runs for /api: Express's 401 without a valid session cookie. */
export const requireLogin = createMiddleware().server(async ({next}) => {
  const {loginRefusal} = await import('../../../server/start/csv-exports')
  return loginRefusal() ?? next()
})

/** A GET handler that sends the export as a CSV download, as the Express route did. */
export function csvExportHandler(build: (params: Record<string, string>) => Promise<CsvExport>) {
  return async ({params}: {params: Record<string, string>}): Promise<Response> => {
    const {runCsvExport} = await import('../../../server/start/csv-exports')
    return runCsvExport(() => build(params))
  }
}
