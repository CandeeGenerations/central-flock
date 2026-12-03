import {createServerFn} from '@tanstack/react-start'

import type {CreateSermonBody} from '../../../server/services/sermons'

// Sermons' server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/sermons, which the legacy build still calls. The login check and error handling come from the
// global middleware in src/start.ts (a sandbox refusal of the generation keeps its message). Server
// code is imported inside each validator and handler, which the client build drops. Creating,
// replacing a transcript and regenerating wait for Claude, as the Express routes did. The sermon
// pipeline's hand-off stays a webhook (src/routes/webhooks/).

type Curation = {used?: boolean; favorite?: boolean}

/** GET /api/sermons?q&series&page&pageSize */
export const getSermonsFn = createServerFn({method: 'GET'})
  .validator(async (data: {q?: string; series?: string; page?: string; pageSize?: string} | undefined) =>
    (await import('../../../server/start/server-fn-input')).queryInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/sermons')).listSermons(data))

/** GET /api/sermons/series */
export const getSermonSeriesFn = createServerFn({method: 'GET'}).handler(async () =>
  (await import('../../../server/services/sermons')).listSermonSeries(),
)

/** POST /api/sermons */
export const createSermonFn = createServerFn({method: 'POST'})
  .validator(
    async (data: CreateSermonBody) =>
      (await import('../../../server/start/server-fn-input')).objectInput(data) as unknown as CreateSermonBody,
  )
  .handler(async ({data}) => (await import('../../../server/services/sermons')).createSermon(data))

/** POST /api/sermons/test-alert */
export const sendTestSermonAlertFn = createServerFn({method: 'POST'}).handler(async () =>
  (await import('../../../server/services/sermon-alerts')).sendTestSermonAlert(),
)

/** GET /api/sermons/:id */
export const getSermonFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/sermons')).getSermon(data.id))

/** PATCH /api/sermons/:id */
export const updateSermonFn = createServerFn({method: 'POST'})
  .validator(
    async (data: {
      id: number
      body: {serviceTimeId?: number; sermonDate?: string; speakerPersonId?: number; title?: string; series?: string}
    }) => (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/sermons')).updateSermon(data.id, data.body))

/** POST /api/sermons/:id/transcript */
export const replaceSermonTranscriptFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {transcript: string}}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) =>
    (await import('../../../server/services/sermons')).replaceSermonTranscript(
      data.id,
      data.body as {transcript?: string},
    ),
  )

/** POST /api/sermons/:id/regenerate */
export const regenerateSermonFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/sermons')).regenerateSermon(data.id))

/** DELETE /api/sermons/:id */
export const deleteSermonFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/sermons')).deleteSermon(data.id))

/** GET /api/sermons/:id/quotes/:quoteId/context */
export const getSermonQuoteContextFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number; quoteId: number}) => {
    const fields = (await import('../../../server/start/server-fn-input')).objectInput(data)
    return {id: Number(fields.id), quoteId: Number(fields.quoteId)}
  })
  .handler(async ({data}) =>
    (await import('../../../server/services/sermons')).getSermonQuoteContext(data.id, data.quoteId),
  )

/** PATCH /api/sermons/:id/quotes/:quoteId */
export const updateSermonQuoteFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; quoteId: number; body: Curation & {editedText?: string | null}}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    const fields = objectInput(data)
    return {id: Number(fields.id), quoteId: Number(fields.quoteId), body: objectInput(fields.body)}
  })
  .handler(async ({data}) =>
    (await import('../../../server/services/sermons')).updateSermonQuote(data.id, data.quoteId, data.body),
  )

/** POST /api/sermons/:id/quotes/:quoteId/promote */
export const promoteSermonQuoteFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; quoteId: number}) => {
    const fields = (await import('../../../server/start/server-fn-input')).objectInput(data)
    return {id: Number(fields.id), quoteId: Number(fields.quoteId)}
  })
  .handler(async ({data}) =>
    (await import('../../../server/services/sermons')).promoteSermonQuote(data.id, data.quoteId),
  )

/** PATCH /api/sermons/:id/reflections/:reflectionId */
export const updateSermonReflectionFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; reflectionId: number; body: Curation & {editedBody?: string | null}}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    const fields = objectInput(data)
    return {id: Number(fields.id), reflectionId: Number(fields.reflectionId), body: objectInput(fields.body)}
  })
  .handler(async ({data}) =>
    (await import('../../../server/services/sermons')).updateSermonReflection(data.id, data.reflectionId, data.body),
  )
