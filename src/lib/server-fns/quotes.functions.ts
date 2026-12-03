import {createServerFn} from '@tanstack/react-start'

import type {QuoteBody} from '../../../server/services/quotes'

// Quotes' server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/quotes, which the legacy build still calls. The login check and error handling come from the
// global middleware in src/start.ts (a sandbox refusal of an AI call keeps its message). Server code
// is imported inside each validator and handler, which the client build drops. Research, the music
// portion and AI tags wait for Claude, as the Express routes did. Quotes captured elsewhere stay a
// webhook (src/routes/webhooks/).

type ListQuery = Record<string, string | undefined> | undefined

/** GET /api/quotes/authors */
export const getQuoteAuthorsFn = createServerFn({method: 'GET'}).handler(async () =>
  (await import('../../../server/services/quotes')).listQuoteAuthors(),
)

/** GET /api/quotes/searches?page&pageSize&q */
export const getQuoteSearchesFn = createServerFn({method: 'GET'})
  .validator(async (data: ListQuery) => (await import('../../../server/start/server-fn-input')).queryInput(data))
  .handler(async ({data}) => (await import('../../../server/services/quotes')).listQuoteSearches(data))

/** GET /api/quotes/searches/:id */
export const getQuoteSearchFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/quotes')).getQuoteSearch(data.id))

/** DELETE /api/quotes/searches/:id */
export const deleteQuoteSearchFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/quotes')).deleteQuoteSearch(data.id))

/** POST /api/quotes/research */
export const researchQuoteTopicFn = createServerFn({method: 'POST'})
  .validator(async (data: {topic: string; includeQuotes?: boolean; includeMusic?: boolean}) =>
    (await import('../../../server/start/server-fn-input')).objectInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/quotes')).researchQuoteTopic(data))

/** POST /api/quotes/searches/:id/music */
export const runQuoteSearchMusicFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/quotes')).runQuoteSearchMusic(data.id))

/** POST /api/quotes/searches/:id/quotes */
export const runQuoteSearchQuotesFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/quotes')).runQuoteSearchQuotes(data.id))

/** POST /api/quotes/ai-tags */
export const aiTagQuoteFn = createServerFn({method: 'POST'})
  .validator(async (data: {quoteText: string}) =>
    (await import('../../../server/start/server-fn-input')).objectInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/quotes')).aiTagQuote(data))

/** GET /api/quotes?page&pageSize&q&author&dateFrom&dateTo&sort&dir */
export const getQuotesFn = createServerFn({method: 'GET'})
  .validator(async (data: ListQuery) => (await import('../../../server/start/server-fn-input')).queryInput(data))
  .handler(async ({data}) => (await import('../../../server/services/quotes')).listQuotes(data))

/** GET /api/quotes/:id */
export const getQuoteFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/quotes')).getQuote(data.id))

/** POST /api/quotes */
export const createQuoteFn = createServerFn({method: 'POST'})
  .validator(
    async (data: QuoteBody) => (await import('../../../server/start/server-fn-input')).objectInput(data) as QuoteBody,
  )
  .handler(async ({data}) => (await import('../../../server/services/quotes')).createQuote(data))

/** PATCH /api/quotes/:id */
export const updateQuoteFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: QuoteBody}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) =>
    (await import('../../../server/services/quotes')).updateQuote(data.id, data.body as QuoteBody),
  )

/** DELETE /api/quotes/:id */
export const deleteQuoteFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/quotes')).deleteQuote(data.id))
