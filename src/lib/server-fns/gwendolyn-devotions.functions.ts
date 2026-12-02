import {createServerFn} from '@tanstack/react-start'

// Gwendolyn's devotionals' server functions (docs/conventions/server-functions.md), one per
// /api/gwendolyn-devotions call. The login check and error handling come from the global middleware
// in src/start.ts; a service's HttpError keeps its status and message. Server code is imported inside
// each handler: the database opens on import, and this module also loads while the build prerenders
// the shell. The validators check the shape the Express routes relied on (an object body, numeric
// ids); the field checks and their messages stay in server/services/gwendolyn-devotions.ts.

type Fields = Record<string, unknown>

/** An object body or query, as Express parsed it; nothing (undefined) reads as empty. */
function fields(data: unknown): Fields {
  if (data == null) return {}
  if (typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected an object')
  return data as Fields
}

/** An id, read as the Express routes read `req.params.id`: parseInt(...). */
function idOf(value: unknown): number {
  return parseInt(String(value))
}

function idField(data: unknown): {id: number} {
  return {id: idOf(fields(data).id)}
}

export const getGwendolynDevotionalsPage = createServerFn({method: 'GET'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {listGwendolynDevotionals} = await import('../../../server/services/gwendolyn-devotions')
    return listGwendolynDevotionals(data)
  })

export const getGwendolynDevotionalById = createServerFn({method: 'GET'})
  .validator(idField)
  .handler(async ({data}) => {
    const {getGwendolynDevotional} = await import('../../../server/services/gwendolyn-devotions')
    return getGwendolynDevotional(data.id)
  })

/** Hashtags and the AI part of the Scripture Check are Claude calls, which refuse in a sandbox. */
export const parseGwendolynDevotionalFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => ({rawText: fields(data).rawText}))
  .handler(async ({data}) => {
    const {parseGwendolynText} = await import('../../../server/services/gwendolyn-devotions')
    return parseGwendolynText(data.rawText)
  })

/** With `ai`, the Not Found Findings go to Claude, which refuses in a sandbox. */
export const checkGwendolynBlocksFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {blocks: input.blocks, ai: input.ai}
  })
  .handler(async ({data}) => {
    const {checkGwendolynBlocks} = await import('../../../server/services/gwendolyn-devotions')
    return checkGwendolynBlocks(data)
  })

export const createGwendolynDevotionalFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => fields(data))
  .handler(async ({data}) => {
    const {createGwendolynDevotional} = await import('../../../server/services/gwendolyn-devotions')
    return createGwendolynDevotional(data)
  })

export const updateGwendolynDevotionalFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {id: idOf(input.id), data: fields(input.data)}
  })
  .handler(async ({data}) => {
    const {updateGwendolynDevotional} = await import('../../../server/services/gwendolyn-devotions')
    return updateGwendolynDevotional(data.id, data.data)
  })

export const updateGwendolynStatusFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {id: idOf(input.id), status: input.status}
  })
  .handler(async ({data}) => {
    const {updateGwendolynStatus} = await import('../../../server/services/gwendolyn-devotions')
    return updateGwendolynStatus(data.id, data.status)
  })

/** A Claude call; refuses in a sandbox. */
export const regenerateGwendolynHashtagsFn = createServerFn({method: 'POST'})
  .validator(idField)
  .handler(async ({data}) => {
    const {regenerateGwendolynHashtags} = await import('../../../server/services/gwendolyn-devotions')
    return regenerateGwendolynHashtags(data.id)
  })

/** Saves a scheduled message; the scheduler sends it later through the Mac bridge. */
export const scheduleGwendolynMessageFn = createServerFn({method: 'POST'})
  .validator((data: unknown) => {
    const input = fields(data)
    return {id: idOf(input.id), scheduledAt: input.scheduledAt, content: input.content}
  })
  .handler(async ({data}) => {
    const {scheduleGwendolynMessage} = await import('../../../server/services/gwendolyn-devotions')
    return scheduleGwendolynMessage(data.id, {scheduledAt: data.scheduledAt, content: data.content})
  })

export const deleteGwendolynDevotionalFn = createServerFn({method: 'POST'})
  .validator(idField)
  .handler(async ({data}) => {
    const {deleteGwendolynDevotional} = await import('../../../server/services/gwendolyn-devotions')
    return deleteGwendolynDevotional(data.id)
  })
