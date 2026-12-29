// Devotion History: one linear timeline of Changes for every devotion, opened from the Devotions list
// and each devotion's page (plans/central-flock-mcp.md decision 37, like Special Music's, ADR 0047).
//
// Every write to `devotions` goes through recordDevotionChange(). A Change stores the before-and-after
// rows of only the devotions it touched. Undo puts the latest Change's `before` rows back, redo its
// `after` rows, and Restore to here reverses every later Change newest first, recorded as one new
// Change.
//
// Left out on purpose:
// - The Passage Pool (no History, decision 33): a devotion brought back from a delete comes back
//   without the Passage that was linked to it, and undoing a Passage pick leaves the Passage used.
import {asc, desc, eq, inArray, lt, sql} from 'drizzle-orm'
import {gunzipSync, gzipSync} from 'node:zlib'

import {db, schema} from '../db/index.js'
import {authored} from '../lib/change-author.js'
import {HttpError} from '../lib/http-error.js'
import {type Page, type PageRequest, pageLimit, toPage} from '../lib/paged.js'

type DevotionRow = typeof schema.devotions.$inferSelect

/** One touched devotion in a Change: null `before` = created, null `after` = deleted. */
export interface TouchedDevotion {
  id: number
  before: DevotionRow | null
  after: DevotionRow | null
}

export interface HistoryEntry {
  id: number
  description: string
  createdAt: string
  undone: boolean
  isBaseline: boolean
}

/** Every devotion, or only these ids. */
function loadDevotions(ids: number[] | 'all'): Map<number, DevotionRow> {
  const out = new Map<number, DevotionRow>()
  if (ids === 'all') {
    for (const row of db.select().from(schema.devotions).all()) out.set(row.id, row)
    return out
  }
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500)
    for (const row of db.select().from(schema.devotions).where(inArray(schema.devotions.id, chunk)).all())
      out.set(row.id, row)
  }
  return out
}

// Content identity, ignoring timestamps, so a save that changed nothing records nothing.
function contentKey(row: DevotionRow | null): string {
  if (!row) return 'null'
  const {createdAt: _c, updatedAt: _u, ...rest} = row
  void _c
  void _u
  return JSON.stringify(rest)
}

const encode = (rows: TouchedDevotion[]) => gzipSync(JSON.stringify(rows))
const decode = (b: Buffer) => JSON.parse(gunzipSync(b).toString('utf8')) as TouchedDevotion[]

/**
 * Puts each devotion back as its state (null = gone), in one go. Numbers are unique and a Change can
 * move them (a renumber, a delete and re-add), so the touched devotions step aside first.
 */
function putBack(states: {id: number; state: DevotionRow | null}[]) {
  const ids = states.map((s) => s.id)
  if (ids.length === 0) return
  db.update(schema.devotions)
    .set({number: sql`-${schema.devotions.id}`})
    .where(inArray(schema.devotions.id, ids))
    .run()
  for (const {id, state} of states) {
    if (!state) {
      db.delete(schema.devotions).where(eq(schema.devotions.id, id)).run()
      continue
    }
    const {id: _id, createdAt, ...fields} = state
    void _id
    const exists = db.select({id: schema.devotions.id}).from(schema.devotions).where(eq(schema.devotions.id, id)).get()
    const values = {...fields, updatedAt: sql`datetime('now')`}
    if (exists) db.update(schema.devotions).set(values).where(eq(schema.devotions.id, id)).run()
    else
      db.insert(schema.devotions)
        .values({...values, id, createdAt})
        .run()
  }
}

function insertChange(description: string, rows: TouchedDevotion[]) {
  // A new Change ends the redo trail.
  db.delete(schema.devotionChanges).where(eq(schema.devotionChanges.undone, true)).run()
  db.insert(schema.devotionChanges)
    .values({description: authored(description), rows: encode(rows)})
    .run()
}

function diff(before: Map<number, DevotionRow>, after: Map<number, DevotionRow>, ids: number[]): TouchedDevotion[] {
  const out: TouchedDevotion[] = []
  for (const id of ids) {
    const b = before.get(id) ?? null
    const a = after.get(id) ?? null
    if (contentKey(b) !== contentKey(a)) out.push({id, before: b, after: a})
  }
  return out
}

export interface RecordOptions<T> {
  /** Devotions the write may change or delete, or 'all' when it can't say (an import, a repair). */
  ids?: number[] | 'all'
  /** Devotions the write created, from its result. */
  created?: (result: T) => number[]
}

// A write inside another recorded write (a backfill creating devotions) is part of the outer Change.
let depth = 0

/**
 * Runs `fn` (a devotion write) as one Change. Name every existing devotion it may touch in `ids` (or
 * 'all') and how to find the ones it creates in `created`. `description` may depend on fn's result.
 * If the write left every devotion as it was, nothing is recorded.
 */
export function recordDevotionChange<T>(
  description: string | ((result: T, touched: TouchedDevotion[]) => string),
  options: RecordOptions<T>,
  fn: () => T,
): T {
  if (depth > 0) return fn()
  return db.transaction(() => {
    depth++
    try {
      const scope = options.ids === 'all' ? 'all' : [...new Set(options.ids ?? [])]
      const before = loadDevotions(scope)
      const result = fn()
      let after: Map<number, DevotionRow>
      let ids: number[]
      if (scope === 'all') {
        after = loadDevotions('all')
        ids = [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => a - b)
      } else {
        ids = [...new Set([...scope, ...(options.created?.(result) ?? [])])]
        after = loadDevotions(ids)
      }
      const touched = diff(before, after, ids)
      if (touched.length)
        insertChange(typeof description === 'function' ? description(result, touched) : description, touched)
      return result
    } finally {
      depth--
    }
  })
}

export const FIELD_LABELS: Record<string, string> = {
  date: 'date',
  number: 'number',
  devotionType: 'type',
  subcode: 'subcode',
  guestSpeaker: 'speaker',
  guestNumber: 'guest number',
  referencedDevotions: 'revisit chain',
  bibleReference: 'Scripture',
  songName: 'song',
  title: 'title',
  talkingPoints: 'talking points',
  youtubeDescription: 'YouTube description',
  facebookDescription: 'Facebook description',
  podcastDescription: 'podcast description',
  produced: 'produced',
  rendered: 'rendered',
  youtube: 'YouTube',
  facebookInstagram: 'Facebook/Instagram',
  podcast: 'podcast',
  notes: 'notes',
  flagged: 'flag',
  chainIgnores: 'chain ignores',
}

/** The fields that differ between two rows, in plain words. */
export function changedFields(before: DevotionRow, after: DevotionRow): string[] {
  return Object.keys(FIELD_LABELS).filter(
    (k) => JSON.stringify(before[k as keyof DevotionRow]) !== JSON.stringify(after[k as keyof DevotionRow]),
  )
}

const numberOf = (t: TouchedDevotion) => (t.after ?? t.before)!.number

/**
 * A Change's words from what it touched: "Added #2345", "Deleted #2345", "Edited #2345: subcode,
 * title", or for several, `<verb> #2345 and #2346` / `<verb> 12 devotions`.
 */
export function describeTouched(touched: TouchedDevotion[], verb = 'Changed'): string {
  if (touched.length === 1) {
    const [t] = touched
    if (!t.before) return `Added #${t.after!.number}`
    if (!t.after) return `Deleted #${t.before.number}`
    const fields = changedFields(t.before, t.after).map((f) => FIELD_LABELS[f])
    return `Edited #${t.after.number}${fields.length ? `: ${fields.join(', ')}` : ''}`
  }
  const numbers = touched.map(numberOf).sort((a, b) => a - b)
  if (numbers.length === 2) return `${verb} #${numbers[0]} and #${numbers[1]}`
  return `${verb} ${numbers.length} devotions`
}

function latestActive() {
  return db
    .select()
    .from(schema.devotionChanges)
    .where(eq(schema.devotionChanges.undone, false))
    .orderBy(desc(schema.devotionChanges.id))
    .limit(1)
    .get()
}

export function undoDevotionChange(): {description: string} {
  return db.transaction(() => {
    const latest = latestActive()
    if (!latest) throw new HttpError(409, 'Nothing to undo')
    putBack(decode(latest.rows).map((t) => ({id: t.id, state: t.before})))
    db.update(schema.devotionChanges).set({undone: true}).where(eq(schema.devotionChanges.id, latest.id)).run()
    return {description: latest.description}
  })
}

export function redoDevotionChange(): {description: string} {
  return db.transaction(() => {
    const next = db
      .select()
      .from(schema.devotionChanges)
      .where(eq(schema.devotionChanges.undone, true))
      .orderBy(asc(schema.devotionChanges.id))
      .limit(1)
      .get()
    if (!next) throw new HttpError(409, 'Nothing to redo')
    putBack(decode(next.rows).map((t) => ({id: t.id, state: t.after})))
    db.update(schema.devotionChanges).set({undone: false}).where(eq(schema.devotionChanges.id, next.id)).run()
    return {description: next.description}
  })
}

/**
 * Rolls back every Change after `id`, newest first. Itself one Change, so a regretted Restore can be
 * undone. A 404 when `id` is not a current Change.
 */
export function restoreDevotionsTo(id: number): {description: string} {
  const target = db.select().from(schema.devotionChanges).where(eq(schema.devotionChanges.id, id)).get()
  if (!target || target.undone) throw new HttpError(404, 'History entry not found')
  const later = db
    .select()
    .from(schema.devotionChanges)
    .where(eq(schema.devotionChanges.undone, false))
    .orderBy(desc(schema.devotionChanges.id))
    .all()
    .filter((c) => c.id > id)
  const when = target.createdAt.replace(' ', 'T') + 'Z'
  const description = `Restored to “${target.description}” (${new Date(when).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  })})`
  // Each devotion goes back to its state before the earliest later Change that touched it.
  const earliest = new Map<number, DevotionRow | null>()
  for (const c of later) for (const t of decode(c.rows)) earliest.set(t.id, t.before)
  recordDevotionChange(description, {ids: [...earliest.keys()]}, () =>
    putBack([...earliest].map(([devotionId, state]) => ({id: devotionId, state}))),
  )
  return {description}
}

/** One page of the History, newest first, with whether undo and redo are possible and which Change is current. */
export function listDevotionHistory(
  request: PageRequest = {},
): Page<HistoryEntry> & {canUndo: boolean; canRedo: boolean; currentId: number | null} {
  const limit = pageLimit(request.limit)
  const rows = db
    .select({
      id: schema.devotionChanges.id,
      description: schema.devotionChanges.description,
      createdAt: schema.devotionChanges.createdAt,
      undone: schema.devotionChanges.undone,
    })
    .from(schema.devotionChanges)
    .where(request.cursor ? lt(schema.devotionChanges.id, request.cursor) : undefined)
    .orderBy(desc(schema.devotionChanges.id))
    .limit(limit + 1)
    .all()
  const redoable = db
    .select({id: schema.devotionChanges.id})
    .from(schema.devotionChanges)
    .where(eq(schema.devotionChanges.undone, true))
    .limit(1)
    .get()
  const current = latestActive()
  const page = toPage(rows, limit)
  return {
    entries: page.entries.map((r) => ({...r, isBaseline: false})),
    nextCursor: page.nextCursor,
    canUndo: !!current,
    canRedo: !!redoable,
    currentId: current?.id ?? null,
  }
}
