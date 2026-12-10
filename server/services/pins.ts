import {asc, eq, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {badRequest, notFound} from '../lib/http-error.js'

// Pins: pages of the app kept on Home (CONTEXT.md → Pin, ADR 0048). A Pin is an address and a label,
// never a pointer to a record, so deleting what it shows leaves it in place.

export type Pin = typeof schema.pins.$inferSelect

const MAX_LABEL = 80

/** An in-app address: starts with one "/", no scheme or host, no fragment. */
export function normalizePinPath(raw: unknown): string {
  if (typeof raw !== 'string') throw badRequest('path is required')
  const path = raw.trim().split('#')[0]
  if (!path.startsWith('/') || path.startsWith('//')) throw badRequest('A Pin must be a page of the app')
  if (path.length > 2000) throw badRequest('That address is too long to pin')
  return path
}

function normalizeLabel(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) throw badRequest('label is required')
  return raw.trim().slice(0, MAX_LABEL)
}

export function listPins(): Pin[] {
  return db.select().from(schema.pins).orderBy(asc(schema.pins.position), asc(schema.pins.id)).all()
}

/** Pins a page at the end of the list. Pinning a page that is already pinned returns that Pin. */
export function addPin(input: {path: unknown; label: unknown}): Pin {
  const path = normalizePinPath(input.path)
  const label = normalizeLabel(input.label)
  const existing = db.select().from(schema.pins).where(eq(schema.pins.path, path)).get()
  if (existing) return existing
  const next = db
    .select({max: sql<number | null>`max(${schema.pins.position})`})
    .from(schema.pins)
    .get()?.max
  return db
    .insert(schema.pins)
    .values({path, label, position: (next ?? -1) + 1})
    .returning()
    .get()
}

export function renamePin(id: number, label: unknown): Pin {
  const row = db
    .update(schema.pins)
    .set({label: normalizeLabel(label)})
    .where(eq(schema.pins.id, id))
    .returning()
    .get()
  if (!row) throw notFound('Pin not found')
  return row
}

export function removePin(id: number): void {
  db.delete(schema.pins).where(eq(schema.pins.id, id)).run()
}

/** Puts the Pins in the given order. Ids it leaves out keep their place after the ones it names. */
export function reorderPins(ids: number[]): Pin[] {
  const current = listPins()
  const known = new Set(current.map((p) => p.id))
  const named = ids.filter((id, i) => known.has(id) && ids.indexOf(id) === i)
  const rest = current.map((p) => p.id).filter((id) => !named.includes(id))
  db.transaction((tx) => {
    ;[...named, ...rest].forEach((id, position) =>
      tx.update(schema.pins).set({position}).where(eq(schema.pins.id, id)).run(),
    )
  })
  return listPins()
}
