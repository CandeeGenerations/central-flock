import {createServerFn} from '@tanstack/react-start'

import type {HymnalFilter} from '../../../server/services/hymn-suggestion'

// Hymns' server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/hymns, which the legacy build still calls. The login check and error handling come from the
// global middleware in src/start.ts (a sandbox refusal of the suggestion keeps its message). Server
// code is imported inside each validator and handler, which the client build drops. A suggestion
// waits for Claude, as the Express route did.

type ListQuery = Record<string, string | undefined> | undefined

/** GET /api/hymns/searches?page&pageSize&q */
export const getHymnSearchesFn = createServerFn({method: 'GET'})
  .validator(async (data: ListQuery) => (await import('../../../server/start/server-fn-input')).queryInput(data))
  .handler(async ({data}) => (await import('../../../server/services/hymns')).listHymnSearches(data))

/** GET /api/hymns/searches/:id */
export const getHymnSearchFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/hymns')).getHymnSearch(data.id))

/** DELETE /api/hymns/searches/:id */
export const deleteHymnSearchFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/hymns')).deleteHymnSearch(data.id))

/** POST /api/hymns/suggest */
export const suggestHymnsFn = createServerFn({method: 'POST'})
  .validator(
    async (data: {
      title: string
      scriptureText: string
      theme: string
      audience: string
      hymnalFilter?: HymnalFilter
    }) => (await import('../../../server/start/server-fn-input')).objectInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/hymns')).suggestHymns(data))

/** GET /api/hymns?page&pageSize&q&book */
export const getHymnsFn = createServerFn({method: 'GET'})
  .validator(async (data: ListQuery) => (await import('../../../server/start/server-fn-input')).queryInput(data))
  .handler(async ({data}) => (await import('../../../server/services/hymns')).listHymns(data))

/** GET /api/hymns/:id */
export const getHymnFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/hymns')).getHymn(data.id))
