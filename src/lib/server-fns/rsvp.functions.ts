import {createServerFn} from '@tanstack/react-start'

import type {CreateRsvpListBody, RsvpEntryUpdate} from '../../../server/services/rsvp'

// RSVP's server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/rsvp, which the legacy build still calls. The login check and error handling come from the
// global middleware in src/start.ts. Server code is imported inside each validator and handler, which
// the client build drops. The public RSVP page stays a webhook (src/routes/webhooks/), gated by the
// entry's public token.

/** GET /api/rsvp/lists?archived=… */
export const getRsvpListsFn = createServerFn({method: 'GET'})
  .validator(async (data: {archived?: string}) =>
    (await import('../../../server/start/server-fn-input')).queryInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).listRsvpLists(data))

/** GET /api/rsvp/lists/:id */
export const getRsvpListFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).getRsvpList(data.id))

/** POST /api/rsvp/lists */
export const createRsvpListFn = createServerFn({method: 'POST'})
  .validator(
    async (data: CreateRsvpListBody) =>
      (await import('../../../server/start/server-fn-input')).objectInput(data) as CreateRsvpListBody,
  )
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).createRsvpList(data))

/** PATCH /api/rsvp/lists/:id */
export const updateRsvpListFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: Partial<CreateRsvpListBody>}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).updateRsvpList(data.id, data.body))

/** DELETE /api/rsvp/lists/:id */
export const deleteRsvpListFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).deleteRsvpList(data.id))

/** POST /api/rsvp/lists/:id/entries */
export const addRsvpEntriesFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {personIds: number[]}}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).addRsvpEntries(data.id, data.body))

/** PATCH /api/rsvp/entries/:id */
export const updateRsvpEntryFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: RsvpEntryUpdate}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) =>
    (await import('../../../server/services/rsvp')).updateRsvpEntry(data.id, data.body as RsvpEntryUpdate),
  )

/** POST /api/rsvp/entries/bulk */
export const bulkUpdateRsvpEntriesFn = createServerFn({method: 'POST'})
  .validator(async (data: {ids: number[]; status?: string; removeFromList?: boolean}) =>
    (await import('../../../server/start/server-fn-input')).objectInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).bulkUpdateRsvpEntries(data))

/** DELETE /api/rsvp/entries/:id */
export const deleteRsvpEntryFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).deleteRsvpEntry(data.id))

/** GET /api/rsvp/lists/:id/non-entries?search&page&limit */
export const getRsvpNonEntriesFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number; query: {search?: string; page?: string; limit?: string}}) =>
    (await import('../../../server/start/server-fn-input')).idWithQueryInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).listRsvpNonEntries(data.id, data.query))

/** GET /api/rsvp/lists/:id/context */
export const getRsvpListContextFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).getRsvpListContext(data.id))

/** POST /api/rsvp/lists/:id/missing-entries */
export const checkMissingRsvpEntriesFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {personIds: number[]}}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).findMissingRsvpEntries(data.id, data.body))

/** POST /api/rsvp/lists/merge/preview */
export const previewRsvpMergeFn = createServerFn({method: 'POST'})
  .validator(async (data: {targetId: number; sourceIds: number[]}) =>
    (await import('../../../server/start/server-fn-input')).objectInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).previewRsvpMerge(data))

/** POST /api/rsvp/lists/merge */
export const mergeRsvpListsFn = createServerFn({method: 'POST'})
  .validator(
    async (data: {
      targetId: number
      sourceIds: number[]
      resolutions: {personId: number; keep: {kind: 'target'} | {kind: 'source'; sourceListId: number}}[]
    }) => (await import('../../../server/start/server-fn-input')).objectInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).mergeRsvpLists(data))

/** GET /api/rsvp/calendar-events?days=… */
export const getRsvpCalendarEventsFn = createServerFn({method: 'GET'})
  .validator(async (data: {days?: string}) => (await import('../../../server/start/server-fn-input')).queryInput(data))
  .handler(async ({data}) => (await import('../../../server/services/rsvp')).listRsvpCalendarEvents(data))
