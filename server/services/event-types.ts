import {asc, eq} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {badRequest, notFound} from '../lib/http-error.js'

// Event Types (schema-core.ts): Central Flock's own labels for synced calendar events. Served by the
// Calendar server functions (src/lib/server-fns/calendar.functions.ts); the Upcoming Events page reads
// each event's type from getCalendarEvents.

export interface EventType {
  id: number
  name: string
  color: string
  keywords: string[]
  sortOrder: number
}

export interface EventTypeInput {
  name?: unknown
  color?: unknown
  keywords?: unknown
}

/** Where an event's type came from: a keyword in its title, a hand pick, or nothing. */
export type EventTypeSource = 'keyword' | 'picked' | null

function parseKeywords(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : []
  } catch {
    return []
  }
}

function toEventType(row: typeof schema.eventTypes.$inferSelect): EventType {
  return {id: row.id, name: row.name, color: row.color, keywords: parseKeywords(row.keywords), sortOrder: row.sortOrder}
}

export function listEventTypes(): EventType[] {
  return db
    .select()
    .from(schema.eventTypes)
    .orderBy(asc(schema.eventTypes.sortOrder), asc(schema.eventTypes.id))
    .all()
    .map(toEventType)
}

function cleanInput(input: EventTypeInput, partial: boolean) {
  const out: {name?: string; color?: string; keywords?: string} = {}
  if (input.name !== undefined || !partial) {
    const name = typeof input.name === 'string' ? input.name.trim() : ''
    if (!name) throw badRequest('Name is required')
    out.name = name
  }
  if (input.color !== undefined || !partial) {
    const color = typeof input.color === 'string' ? input.color.trim() : ''
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw badRequest('Colour must be a hex colour like #3B82F6')
    out.color = color
  }
  if (input.keywords !== undefined || !partial) {
    const list = Array.isArray(input.keywords) ? input.keywords : []
    const keywords = [
      ...new Set(
        list
          .filter((k): k is string => typeof k === 'string')
          .map((k) => k.trim())
          .filter(Boolean),
      ),
    ]
    out.keywords = JSON.stringify(keywords)
  }
  return out
}

export function createEventType(input: EventTypeInput): EventType {
  const values = cleanInput(input, false) as {name: string; color: string; keywords: string}
  const last = listEventTypes().at(-1)
  const row = db
    .insert(schema.eventTypes)
    .values({...values, sortOrder: (last?.sortOrder ?? -1) + 1})
    .returning()
    .get()
  return toEventType(row)
}

export function updateEventType(id: number, input: EventTypeInput): EventType {
  const values = cleanInput(input, true)
  const row = db.update(schema.eventTypes).set(values).where(eq(schema.eventTypes.id, id)).returning().get()
  if (!row) throw notFound('Event type not found')
  return toEventType(row)
}

/** Deleting a type also drops its hand picks (the foreign key cascades); those events fall back to keywords. */
export function deleteEventType(id: number): {ok: true} {
  const row = db.delete(schema.eventTypes).where(eq(schema.eventTypes.id, id)).returning().get()
  if (!row) throw notFound('Event type not found')
  return {ok: true}
}

/** Puts the types in the given order; ids not listed keep their place after the listed ones. */
export function reorderEventTypes(ids: number[]): EventType[] {
  db.transaction((tx) => {
    ids.forEach((id, i) => {
      tx.update(schema.eventTypes).set({sortOrder: i}).where(eq(schema.eventTypes.id, id)).run()
    })
  })
  return listEventTypes()
}

/**
 * Picks an event's type by hand: a type id, `null` for "no type", or `'auto'` to go back to keywords.
 * A repeating event's occurrences share one uid, so a pick covers all of them.
 */
export function setEventTypePick(eventUid: string, eventTypeId: number | null | 'auto'): {ok: true} {
  if (!eventUid) throw badRequest('Event is required')
  if (eventTypeId === 'auto') {
    db.delete(schema.calendarEventTypePicks).where(eq(schema.calendarEventTypePicks.eventUid, eventUid)).run()
    return {ok: true}
  }
  if (eventTypeId !== null) {
    const exists = db
      .select({id: schema.eventTypes.id})
      .from(schema.eventTypes)
      .where(eq(schema.eventTypes.id, eventTypeId))
      .get()
    if (!exists) throw notFound('Event type not found')
  }
  db.insert(schema.calendarEventTypePicks)
    .values({eventUid, eventTypeId})
    .onConflictDoUpdate({target: schema.calendarEventTypePicks.eventUid, set: {eventTypeId}})
    .run()
  return {ok: true}
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * The keyword half of the matcher: the first type (in the order given) with a keyword that is a whole
 * word of the title, case-insensitively ("OUT" matches "Angie - OUT" and "Frank out", not "Outreach").
 */
export function keywordMatcher(types: Pick<EventType, 'id' | 'keywords'>[]) {
  const matchers = types.map((t) => ({
    id: t.id,
    patterns: t.keywords.map((k) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(k)}($|[^\\p{L}\\p{N}])`, 'iu')),
  }))
  return (title: string): number | null => matchers.find((m) => m.patterns.some((p) => p.test(title)))?.id ?? null
}

/** The matcher getCalendarEvents uses: a hand pick wins, then title keywords. */
export function eventTypeResolver(types: EventType[] = listEventTypes()) {
  const picks = new Map(
    db
      .select()
      .from(schema.calendarEventTypePicks)
      .all()
      .map((p) => [p.eventUid, p.eventTypeId] as const),
  )
  const byKeyword = keywordMatcher(types)
  return (event: {eventUid: string; title: string}): {typeId: number | null; typeSource: EventTypeSource} => {
    if (picks.has(event.eventUid)) return {typeId: picks.get(event.eventUid) ?? null, typeSource: 'picked'}
    const typeId = byKeyword(event.title)
    return typeId !== null ? {typeId, typeSource: 'keyword'} : {typeId: null, typeSource: null}
  }
}
