import {createServerFn} from '@tanstack/react-start'

import type {CreateSpecialBody} from '../../../server/services/specials'
import {pageInput} from './validate'

// Special Music's server functions (docs/conventions/server-functions.md): the same data and errors
// as /api/specials under Express. The login check and error handling come from the global middleware
// in src/start.ts. Server code is imported inside each validator and handler, which the client build
// drops. Sheet music is uploaded as base64 in the call (as the JSON body carried it) and served from
// /uploads, so no server route is needed. The YouTube extraction answers any failure, a sandbox
// refusal included, as a 400 with its message, as the Express route did.

type ListQuery = Record<string, string | undefined> | undefined
type UpdateBody = Partial<CreateSpecialBody> & {status?: string}

/** GET /api/specials?status&serviceTimeId&type&q */
export const getSpecialsFn = createServerFn({method: 'GET'})
  .validator(async (data: ListQuery) => (await import('../../../server/start/server-fn-input')).queryInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).listSpecials(data))

/** GET /api/specials/:id */
export const getSpecialFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).getSpecial(data.id))

/** POST /api/specials */
export const createSpecialFn = createServerFn({method: 'POST'})
  .validator(async (data: CreateSpecialBody) =>
    (await import('../../../server/start/server-fn-input')).objectInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/specials')).createSpecial(data))

/** PATCH /api/specials/:id */
export const updateSpecialFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: UpdateBody}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/specials')).updateSpecial(data.id, data.body))

/** POST /api/specials/:id/mark-reviewed */
export const markSpecialReviewedFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).markSpecialReviewed(data.id))

/** DELETE /api/specials/:id */
export const deleteSpecialFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).deleteSpecial(data.id))

/** POST /api/specials/:id/sheet-music: `{fileName, fileData}`, fileData base64 or a data: URL. */
export const uploadSpecialSheetMusicFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {fileName: string; fileData: string}}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) =>
    (await import('../../../server/services/specials')).uploadSpecialSheetMusic(
      data.id,
      data.body as {fileName?: string; fileData?: string},
    ),
  )

/** DELETE /api/specials/:id/sheet-music */
export const removeSpecialSheetMusicFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).removeSpecialSheetMusic(data.id))

/** POST /api/specials/from-youtube */
export const extractSpecialFromYoutubeFn = createServerFn({method: 'POST'})
  .validator(async (data: {url: string}) => (await import('../../../server/start/server-fn-input')).objectInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).extractSpecialFromYoutube(data))

/** GET /api/specials/repeat-warnings/check?songTitle&hymnId&performerIds&excludeSpecialId */
export const getSpecialRepeatWarningsFn = createServerFn({method: 'GET'})
  .validator(async (data: ListQuery) => (await import('../../../server/start/server-fn-input')).queryInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).checkSpecialRepeatWarnings(data))

/** GET /api/specials/by-person/:personId */
export const getSpecialsByPersonFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).listSpecialsByPerson(data.id))

/** GET /api/specials/by-hymn/:hymnId */
export const getSpecialsByHymnFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).listSpecialsByHymn(data.id))

// --- History (docs/adr/0047) --------------------------------------------------------------------

export const getSpecialMusicHistoryFn = createServerFn({method: 'GET'})
  .validator(pageInput)
  .handler(async ({data}) => (await import('../../../server/services/specials')).getSpecialMusicHistory(data))

export const undoSpecialMusicFn = createServerFn({method: 'POST'}).handler(async () =>
  (await import('../../../server/services/specials')).undoSpecialMusic(),
)

export const redoSpecialMusicFn = createServerFn({method: 'POST'}).handler(async () =>
  (await import('../../../server/services/specials')).redoSpecialMusic(),
)

export const restoreSpecialMusicFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/specials')).restoreSpecialMusic(data.id))
