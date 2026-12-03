import {createServerFn} from '@tanstack/react-start'

import type {ImportExecuteInput, ImportPreviewInput} from '../../../server/services/csv-import'

// CSV import's server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/import, which the legacy build still calls. The login check and error handling come from the
// global middleware in src/start.ts. Server code is imported inside each validator and handler, which
// the client build drops. Start reads a POST body with no size limit; Express allowed 20 MB.

/**
 * POST /api/import/preview: the body's fields reach the service unchecked (a bad one is its 400).
 * The preview echoes every row, so a large file makes a large answer: it goes back as a plain JSON
 * Response (the client reads it with .json()), because Start's serializer refuses a result over
 * 32 MB, which a CSV well under Express's 20 MB request limit reaches (200k short rows, 6 MB, did).
 */
export const previewImportFn = createServerFn({method: 'POST'})
  .validator(async (data: ImportPreviewInput) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as unknown as ImportPreviewInput
  })
  .handler(async ({data}) => {
    const {previewImport} = await import('../../../server/services/csv-import')
    return Response.json(previewImport(data))
  })

/** POST /api/import/execute: the body's fields reach the service unchecked (a bad one is its 500). */
export const executeImportFn = createServerFn({method: 'POST'})
  .validator(async (data: ImportExecuteInput) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data) as unknown as ImportExecuteInput
  })
  .handler(async ({data}) => {
    const {executeImport} = await import('../../../server/services/csv-import')
    return executeImport(data)
  })
