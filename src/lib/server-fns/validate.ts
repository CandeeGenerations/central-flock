// Input checks for server-function validators (docs/conventions/server-functions.md). They check what
// the Express route relied on — an object, a numeric id, a string key — and no more: the service
// answers a missing or bad field with the same 400 message the route did. A failed check means the
// caller isn't our client, so it throws a plain Error (a 500, reported).

export type Search = {search?: string} | undefined

export function inputObject(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('Invalid input')
  return data as Record<string, unknown>
}

/** `{id}` (a number, possibly NaN when a route param wasn't one: the service answers "not found"). */
export function idInput(data: unknown): {id: number} {
  const {id} = inputObject(data)
  if (typeof id !== 'number') throw new Error('Invalid input: id')
  return {id}
}

/** `{id, ...body}`: the id checked, the body passed on as the Express route took `req.body`. */
export function idAndBody<T>(data: unknown): {id: number; body: T} {
  const {id, body} = inputObject(data)
  if (typeof id !== 'number') throw new Error('Invalid input: id')
  return {id, body: inputObject(body) as T}
}

/** An optional `{search}` string. */
export function searchInput(data: unknown): {search?: string} {
  if (data === undefined) return {}
  const {search} = inputObject(data)
  if (search !== undefined && typeof search !== 'string') throw new Error('Invalid input: search')
  return {search: search || undefined}
}

/** `{ids}` for a bulk delete; a missing or empty list reaches the service, which answers 400. */
export function idsInput(data: unknown): {ids?: number[]} {
  const {ids} = inputObject(data)
  if (ids === undefined || ids === null) return {}
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'number')) throw new Error('Invalid input: ids')
  return {ids}
}

/** A string field (a key or a provider name from the URL path under Express). */
export function stringField<K extends string>(data: unknown, key: K): Record<K, string> {
  const value = inputObject(data)[key]
  if (typeof value !== 'string') throw new Error(`Invalid input: ${key}`)
  return {[key]: value} as Record<K, string>
}

/** An optional `{cursor, limit}` for a newest-first paged list (server/lib/paged.ts). */
export function pageInput(data: unknown): {cursor?: number; limit?: number} {
  if (data === undefined || data === null) return {}
  const {cursor, limit} = inputObject(data)
  if (cursor !== undefined && cursor !== null && typeof cursor !== 'number') throw new Error('Invalid input: cursor')
  if (limit !== undefined && limit !== null && typeof limit !== 'number') throw new Error('Invalid input: limit')
  return {cursor: cursor ?? undefined, limit: limit ?? undefined}
}
