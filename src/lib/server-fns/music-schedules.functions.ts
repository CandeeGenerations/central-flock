import {createServerFn} from '@tanstack/react-start'

// The Music Schedule's server functions (docs/conventions/server-functions.md): the same data and
// errors as /api/schedules/music, which the legacy build still calls. The login check and error
// handling come from the global middleware in src/start.ts; a service's HttpError keeps its status and
// message. Server code is imported inside each validator and handler, which the client build drops.
// The validators check the shape the Express routes relied on (an object body, `Number(...)` path
// parameters, string query values) and leave the field checks to server/services/music-schedules.ts.

const service = () => import('../../../server/services/music-schedules')

async function fields(data: unknown): Promise<Record<string, unknown>> {
  const {objectInput} = await import('../../../server/start/server-fn-input')
  return objectInput(data)
}

async function query(data: unknown): Promise<Record<string, string>> {
  const {queryInput} = await import('../../../server/start/server-fn-input')
  return queryInput(data)
}

/** `{id, serviceId}` path parameters, read as `Number(req.params.…)`. */
async function serviceIds(data: unknown) {
  const f = await fields(data)
  return {id: Number(f.id), serviceId: Number(f.serviceId)}
}

/** `{id, serviceId, body}`: the path parameters and a JSON body. */
async function serviceIdsWithBody(data: unknown) {
  const f = await fields(data)
  return {id: Number(f.id), serviceId: Number(f.serviceId), body: await fields(f.body)}
}

async function idWithBody(data: unknown) {
  const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
  return idWithBodyInput(data)
}

async function id(data: unknown) {
  const {idInput} = await import('../../../server/start/server-fn-input')
  return idInput(data)
}

// --- Reads --------------------------------------------------------------------------------------

/** GET /api/schedules/music?year=. */
export const getMusicWeeksFn = createServerFn({method: 'GET'})
  .validator((data: {year?: string} | undefined) => query(data))
  .handler(async ({data}) => (await service()).listMusicWeeks(data))

/** GET /api/schedules/music/years. */
export const getMusicWeekYearsFn = createServerFn({method: 'GET'}).handler(async () =>
  (await service()).listMusicWeekYears(),
)

/** GET /api/schedules/music/:id. */
export const getMusicWeekFn = createServerFn({method: 'GET'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).getMusicWeek(data.id))

/** GET /api/schedules/music/copy-sources?exclude=. */
export const getCopySourcesFn = createServerFn({method: 'GET'})
  .validator((data: {exclude?: string}) => query(data))
  .handler(async ({data}) => (await service()).listCopySources(data))

/** GET /api/schedules/music/hymns?q=. */
export const searchMusicHymnsFn = createServerFn({method: 'GET'})
  .validator((data: {q?: string}) => query(data))
  .handler(async ({data}) => (await service()).searchMusicHymns(data))

/** GET /api/schedules/music/episodes/next?year=. */
export const getNextEpisodeFn = createServerFn({method: 'GET'})
  .validator((data: {year?: string}) => query(data))
  .handler(async ({data}) => (await service()).nextEpisode(data))

// --- Weeks --------------------------------------------------------------------------------------

/** POST /api/schedules/music. */
export const createMusicWeekFn = createServerFn({method: 'POST'})
  .validator((data: {weekStart: string}) => fields(data))
  .handler(async ({data}) => (await service()).createMusicWeek(data))

/** PATCH /api/schedules/music/:id. */
export const updateMusicWeekFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {status?: 'draft' | 'final'; note?: string}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).updateMusicWeek(data.id, data.body))

/** POST /api/schedules/music/:id/copy. */
export const copyMusicWeekFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {weekStart: string}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).copyMusicWeek(data.id, data.body))

/** DELETE /api/schedules/music/:id. */
export const deleteMusicWeekFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).deleteMusicWeek(data.id))

// --- Services -----------------------------------------------------------------------------------

/** POST /api/schedules/music/:id/services. */
export const addMusicServiceFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {name: string; date: string; time?: string}}) => idWithBody(data))
  .handler(async ({data}) => (await service()).addMusicService(data.id, data.body))

/** PATCH /api/schedules/music/:id/services/:serviceId. */
export const updateMusicServiceFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; serviceId: number; body: object}) => serviceIdsWithBody(data))
  .handler(async ({data}) => (await service()).updateMusicService(data.id, data.serviceId, data.body))

/** DELETE /api/schedules/music/:id/services/:serviceId. */
export const deleteMusicServiceFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; serviceId: number}) => serviceIds(data))
  .handler(async ({data}) => (await service()).deleteMusicService(data.id, data.serviceId))

/** PUT /api/schedules/music/:id/services/:serviceId/lines. */
export const saveMusicLinesFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; serviceId: number; body: {lines: object[]}}) => serviceIdsWithBody(data))
  .handler(async ({data}) => (await service()).saveMusicLines(data.id, data.serviceId, data.body))

/** POST /api/schedules/music/:id/services/:serviceId/copy-order. */
export const copyServiceOrderFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; serviceId: number; body: {fromServiceId: number}}) => serviceIdsWithBody(data))
  .handler(async ({data}) => (await service()).copyServiceOrder(data.id, data.serviceId, data.body))

/** PUT /api/schedules/music/:id/services/:serviceId/booth-lines. */
export const saveBoothLinesFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; serviceId: number; body: {boothLines: object[]}}) => serviceIdsWithBody(data))
  .handler(async ({data}) => (await service()).saveBoothLines(data.id, data.serviceId, data.body))

/** POST /api/schedules/music/:id/services/:serviceId/booth-lines/:slot/rewrite. */
export const rewriteBoothLineFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; serviceId: number; slot: string}) => {
    const f = await fields(data)
    return {id: Number(f.id), serviceId: Number(f.serviceId), slot: String(f.slot)}
  })
  .handler(async ({data}) => (await service()).rewriteBoothLine(data.id, data.serviceId, data.slot))

/** POST /api/schedules/music/:id/services/:serviceId/save-as-default. */
export const saveServiceAsDefaultFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; serviceId: number}) => serviceIds(data))
  .handler(async ({data}) => (await service()).saveServiceAsDefault(data.id, data.serviceId))
