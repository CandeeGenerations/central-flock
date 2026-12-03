import {createServerFn} from '@tanstack/react-start'

// Events Story's server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/events-story, which the legacy build still calls. The login check and error handling come from
// the global middleware in src/start.ts. Server code is imported inside each validator and handler,
// which the client build drops.
//
// "Make draft", approve, retry and redraft return as soon as the run row is updated; Canva and
// Metricool run in the background, as from Express. Their progress is in the run row, which the UI
// polls with getEventsStoryRunFn and which boot recovery (recoverInterruptedRuns) reads, whichever
// entry started the run. A late approval comes back as `{ok: false, late: true, suggestion}` (Express
// answered 409 with the same suggestion).

type RunInput = {postDate: string; postMinute: number; lines: unknown[]}

/** GET /api/events-story/weeks */
export const getEventsStoryWeeksFn = createServerFn({method: 'GET'}).handler(async () =>
  (await import('../../../server/services/events-story/endpoints')).getStoryWeeks(),
)

/** GET /api/events-story/prepare?date&week&fresh */
export const prepareEventsStoryFn = createServerFn({method: 'GET'})
  .validator(async (data: {date?: string; week?: string; fresh?: string} | undefined) =>
    (await import('../../../server/start/server-fn-input')).queryInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/events-story/endpoints')).prepareStory(data))

/** GET /api/events-story/day?date */
export const getEventsStoryDayFn = createServerFn({method: 'GET'})
  .validator(async (data: {date: string}) => (await import('../../../server/start/server-fn-input')).queryInput(data))
  .handler(async ({data}) => (await import('../../../server/services/events-story/endpoints')).getStoryDay(data))

/** GET /api/events-story/runs/open */
export const getOpenEventsStoryRunFn = createServerFn({method: 'GET'}).handler(async () =>
  (await import('../../../server/services/events-story/endpoints')).getOpenStoryRun(),
)

/** GET /api/events-story/runs?page&pageSize */
export const getEventsStoryRunsFn = createServerFn({method: 'GET'})
  .validator(async (data: {page: string; pageSize: string}) =>
    (await import('../../../server/start/server-fn-input')).queryInput(data),
  )
  .handler(async ({data}) => (await import('../../../server/services/events-story/endpoints')).listStoryRuns(data))

/** GET /api/events-story/runs/:id: the progress poll. */
export const getEventsStoryRunFn = createServerFn({method: 'GET'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/events-story/endpoints')).getStoryRun(data.id))

/** POST /api/events-story/runs */
export const startEventsStoryRunFn = createServerFn({method: 'POST'})
  .validator(async (data: RunInput) => (await import('../../../server/start/server-fn-input')).objectInput(data))
  .handler(async ({data}) => (await import('../../../server/services/events-story/endpoints')).startStoryRun(data))

/** PUT /api/events-story/runs/:id */
export const saveEventsStoryRunFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: RunInput}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) =>
    (await import('../../../server/services/events-story/endpoints')).saveStoryRun(data.id, data.body),
  )

/** POST /api/events-story/runs/:id/draft */
export const draftEventsStoryRunFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: RunInput}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) =>
    (await import('../../../server/services/events-story/endpoints')).draftStoryRun(data.id, data.body),
  )

/** POST /api/events-story/runs/:id/edit */
export const reopenEventsStoryRunFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/events-story/endpoints')).reopenStoryRun(data.id))

/** POST /api/events-story/runs/:id/approve: `body` is `{}` or the confirmed `{postDate, postMinute}`. */
export const approveEventsStoryRunFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {postDate?: string; postMinute?: number}}) =>
    (await import('../../../server/start/server-fn-input')).idWithBodyInput(data),
  )
  .handler(async ({data}) =>
    (await import('../../../server/services/events-story/endpoints')).approveStoryRun(data.id, data.body),
  )

/** POST /api/events-story/runs/:id/retry */
export const retryEventsStoryRunFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/events-story/endpoints')).retryStoryRun(data.id))

/** POST /api/events-story/runs/:id/discard */
export const discardEventsStoryRunFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/events-story/endpoints')).discardStoryRun(data.id))

/** POST /api/events-story/runs/:id/redraft */
export const redraftEventsStoryRunFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number}) => (await import('../../../server/start/server-fn-input')).idInput(data))
  .handler(async ({data}) => (await import('../../../server/services/events-story/endpoints')).redraftStoryRun(data.id))
