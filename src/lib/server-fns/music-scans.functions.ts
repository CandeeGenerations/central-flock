import {createServerFn} from '@tanstack/react-start'

// Schedule Scan's server functions (docs/conventions/server-functions.md): the same data and errors as
// /api/schedules/music/scans, which the legacy build still calls. Server code is imported inside each
// validator and handler, which the client build drops. Errors reach the client with only their
// message, so a 409's `weekId` (sent next to `error` by Express) is not carried; nothing reads it.

const service = () => import('../../../server/services/music-scans')

async function id(data: unknown) {
  const {idInput} = await import('../../../server/start/server-fn-input')
  return idInput(data)
}

export const getMusicScansFn = createServerFn({method: 'GET'}).handler(async () => (await service()).listMusicScans())

export const getMusicScanFn = createServerFn({method: 'GET'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).getMusicScan(data.id))

/**
 * POST /api/schedules/music/scans: photos as image data URLs, up to 6 (the body limit is Start's, which
 * took more than Express's 20 MB in the parity check). Runs the AI read, as long as the route did.
 *
 * The route answers a failed read (a sandbox refusal too) with 502 and "Couldn’t read the photos: …".
 * A server function can't use 502: the client's fetch reads a gateway status as "Server unreachable"
 * (src/lib/server-fn.ts). So it answers 500 with the same message, still kept out of Sentry.
 */
export const createMusicScanFn = createServerFn({method: 'POST'})
  .validator(async (data: {photos: string[]}) => {
    const {objectInput} = await import('../../../server/start/server-fn-input')
    return objectInput(data)
  })
  .handler(async ({data}) => {
    const {createMusicScan, SCAN_READ_FAILED_STATUS} = await service()
    const {HttpError} = await import('../../../server/lib/http-error')
    try {
      return await createMusicScan(data)
    } catch (error) {
      if (error instanceof HttpError && error.status === SCAN_READ_FAILED_STATUS) {
        throw new HttpError(500, error.message)
      }
      throw error
    }
  })

export const updateMusicScanFn = createServerFn({method: 'POST'})
  .validator(async (data: {id: number; body: {services: object[]}}) => {
    const {idWithBodyInput} = await import('../../../server/start/server-fn-input')
    return idWithBodyInput(data)
  })
  .handler(async ({data}) => (await service()).updateMusicScan(data.id, data.body))

export const applyMusicScanFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).applyMusicScan(data.id))

export const discardMusicScanFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => id(data))
  .handler(async ({data}) => (await service()).discardMusicScan(data.id))
