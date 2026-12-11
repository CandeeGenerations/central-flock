// Special Music History: one linear timeline of Changes for every Special, opened from the Specials
// pages and the Special Music Schedule. See CONTEXT.md → History and docs/adr/0047.
//
// Every write to `special_music` and `special_music_performers` goes through recordSpecialChange().
// Unlike Calendar Print (whole snapshots, ADR 0041), a Change stores the before-and-after rows,
// performers included, of only the Specials it touched: the table goes back years. Undo puts the
// latest Change's `before` rows back, redo its `after` rows, and Restore to here reverses every later
// Change newest first, recorded as one new Change.
//
// Left out on purpose:
// - The nightly will-perform → needs-review roll-over is never recorded; after an undo, redo or
//   Restore a put-back Special's status is re-derived from its date, so a stale status never returns.
// - Sheet music (a file on disk) is not part of a Change: putting a row back keeps the Special's
//   current sheet, and a Special brought back from a delete gets its sheet only if the file is still
//   there.
// - Things deleted since (a person, a hymn, a service time) are skipped when a row is put back rather
//   than failing; a Special whose service time is gone comes back as a one-off "Removed service".
import {asc, desc, eq, inArray, lt, sql} from 'drizzle-orm'
import fs from 'fs'
import {gunzipSync, gzipSync} from 'node:zlib'

import {db, schema} from '../db/index.js'
import {authored} from '../lib/change-author.js'
import {HttpError} from '../lib/http-error.js'
import {type Page, type PageRequest, pageLimit, toPage} from '../lib/paged.js'
import {urlToDiskPath} from '../lib/uploads.js'

type SpecialRow = typeof schema.specialMusic.$inferSelect
type PerformerRow = Omit<typeof schema.specialMusicPerformers.$inferSelect, 'specialMusicId'>

/** One Special as History stores it: its row and its performers. */
export interface StoredSpecial {
  row: SpecialRow
  performers: PerformerRow[]
}

/** One touched Special in a Change: null `before` = created, null `after` = deleted. */
export interface TouchedSpecial {
  id: number
  before: StoredSpecial | null
  after: StoredSpecial | null
}

export interface HistoryEntry {
  id: number
  description: string
  createdAt: string
  undone: boolean
  isBaseline: boolean
}

function loadSpecials(ids: number[]): Map<number, StoredSpecial> {
  const out = new Map<number, StoredSpecial>()
  if (ids.length === 0) return out
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500)
    for (const row of db.select().from(schema.specialMusic).where(inArray(schema.specialMusic.id, chunk)).all())
      out.set(row.id, {row, performers: []})
    const links = db
      .select()
      .from(schema.specialMusicPerformers)
      .where(inArray(schema.specialMusicPerformers.specialMusicId, chunk))
      .orderBy(asc(schema.specialMusicPerformers.ordering), asc(schema.specialMusicPerformers.personId))
      .all()
    for (const {specialMusicId, ...link} of links) out.get(specialMusicId)?.performers.push(link)
  }
  return out
}

// Content identity, ignoring timestamps and the sheet, so a save that changed nothing records nothing.
function contentKey(s: StoredSpecial | null): string {
  if (!s) return 'null'
  const {createdAt: _c, updatedAt: _u, sheetMusicPath: _s, ...rest} = s.row
  void _c
  void _u
  void _s
  return JSON.stringify([rest, s.performers])
}

const encode = (rows: TouchedSpecial[]) => gzipSync(JSON.stringify(rows))
const decode = (b: Buffer) => JSON.parse(gunzipSync(b).toString('utf8')) as TouchedSpecial[]

/** Today as the roll-over sees it: SQLite's local date, so both agree on which day has passed. */
export function localToday(): string {
  return db.get<{today: string}>(sql`SELECT date('now', 'localtime') AS today`).today
}

/**
 * Status after a put-back, as the nightly roll-over would leave it: a will-perform Special dated before
 * today (local time, like the roll-over's `date('now', 'localtime')`) needs review; one dated today or
 * later will perform.
 */
function rederive(row: SpecialRow): SpecialRow['status'] {
  if (row.date >= localToday()) return row.status === 'needs_review' ? 'will_perform' : row.status
  return row.status === 'will_perform' ? 'needs_review' : row.status
}

/** The service label a Special gets when its service time was deleted after the Change. */
export const REMOVED_SERVICE_LABEL = 'Removed service'

function sheetStillThere(sheet: string | null): string | null {
  if (!sheet) return null
  try {
    return fs.existsSync(urlToDiskPath(sheet)) ? sheet : null
  } catch {
    return null
  }
}

/**
 * Puts one Special back as `state` (null = gone). `other` is the Change's opposite side: a sheet the
 * Change itself moved (a Bot's switch or new song) goes back with it, unless a sheet was uploaded or
 * removed since. Other sheet edits aren't recorded, so an undo leaves them alone.
 */
function putBack(id: number, state: StoredSpecial | null, other: StoredSpecial | null = null) {
  if (!state) {
    db.delete(schema.specialMusic).where(eq(schema.specialMusic.id, id)).run()
    return
  }
  const {sheetMusicPath, createdAt, ...fields} = state.row
  const hymnLives =
    fields.hymnId == null ||
    !!db.select({id: schema.hymns.id}).from(schema.hymns).where(eq(schema.hymns.id, fields.hymnId)).get()
  // A service time deleted since can't be referenced (restrict FK): the Special comes back as a
  // one-off service, which needs a label.
  const serviceLives =
    fields.serviceTimeId == null ||
    !!db
      .select({id: schema.serviceTimes.id})
      .from(schema.serviceTimes)
      .where(eq(schema.serviceTimes.id, fields.serviceTimeId))
      .get()
  const values = {
    ...fields,
    hymnId: hymnLives ? fields.hymnId : null,
    serviceTimeId: serviceLives ? fields.serviceTimeId : null,
    serviceLabel: serviceLives ? fields.serviceLabel : fields.serviceLabel || REMOVED_SERVICE_LABEL,
    status: rederive(state.row),
  }
  const current = db
    .select({id: schema.specialMusic.id, sheetMusicPath: schema.specialMusic.sheetMusicPath})
    .from(schema.specialMusic)
    .where(eq(schema.specialMusic.id, id))
    .get()
  if (current) {
    const moved = other && other.row.sheetMusicPath !== sheetMusicPath
    const untouched = moved && current.sheetMusicPath === other.row.sheetMusicPath
    const sheet = untouched ? {sheetMusicPath: sheetStillThere(sheetMusicPath)} : {}
    db.update(schema.specialMusic)
      .set({...values, ...sheet})
      .where(eq(schema.specialMusic.id, id))
      .run()
  } else
    db.insert(schema.specialMusic)
      .values({...values, id, createdAt, sheetMusicPath: sheetStillThere(sheetMusicPath)})
      .run()

  db.delete(schema.specialMusicPerformers).where(eq(schema.specialMusicPerformers.specialMusicId, id)).run()
  const personIds = state.performers.map((p) => p.personId)
  const living = new Set(
    personIds.length
      ? db
          .select({id: schema.people.id})
          .from(schema.people)
          .where(inArray(schema.people.id, personIds))
          .all()
          .map((p) => p.id)
      : [],
  )
  const links = state.performers.filter((p) => living.has(p.personId)).map((p) => ({...p, specialMusicId: id}))
  if (links.length) db.insert(schema.specialMusicPerformers).values(links).run()
}

function insertChange(description: string, rows: TouchedSpecial[]) {
  // A new Change ends the redo trail.
  db.delete(schema.specialMusicChanges).where(eq(schema.specialMusicChanges.undone, true)).run()
  db.insert(schema.specialMusicChanges)
    .values({description: authored(description), rows: encode(rows)})
    .run()
}

/** Compares before and after for each id; only the Specials that really changed are kept. */
function diff(ids: number[], before: Map<number, StoredSpecial>): TouchedSpecial[] {
  const after = loadSpecials(ids)
  const out: TouchedSpecial[] = []
  for (const id of ids) {
    const b = before.get(id) ?? null
    const a = after.get(id) ?? null
    if (contentKey(b) !== contentKey(a)) out.push({id, before: b, after: a})
  }
  return out
}

export interface RecordOptions<T> {
  /** Specials the write may change or delete. */
  ids?: number[]
  /** Specials the write created, from its result. */
  created?: (result: T) => number[]
}

/**
 * Runs `fn` (a Special Music write) as one Change. Name every existing Special it may touch in `ids`
 * and how to find the ones it creates in `created`. `description` may depend on fn's result. If the
 * write left every Special as it was, nothing is recorded.
 */
export function recordSpecialChange<T>(
  description: string | ((result: T) => string),
  options: RecordOptions<T>,
  fn: () => T,
): T {
  return db.transaction(() => {
    const ids = [...new Set(options.ids ?? [])]
    const before = loadSpecials(ids)
    const result = fn()
    const all = [...new Set([...ids, ...(options.created?.(result) ?? [])])]
    const touched = diff(all, before)
    if (touched.length) insertChange(typeof description === 'function' ? description(result) : description, touched)
    return result
  })
}

function latestActive() {
  return db
    .select()
    .from(schema.specialMusicChanges)
    .where(eq(schema.specialMusicChanges.undone, false))
    .orderBy(desc(schema.specialMusicChanges.id))
    .limit(1)
    .get()
}

export function undo(): {description: string} | null {
  return db.transaction(() => {
    const latest = latestActive()
    if (!latest) return null
    for (const t of decode(latest.rows).reverse()) putBack(t.id, t.before, t.after)
    db.update(schema.specialMusicChanges).set({undone: true}).where(eq(schema.specialMusicChanges.id, latest.id)).run()
    return {description: latest.description}
  })
}

export function redo(): {description: string} | null {
  return db.transaction(() => {
    const next = db
      .select()
      .from(schema.specialMusicChanges)
      .where(eq(schema.specialMusicChanges.undone, true))
      .orderBy(asc(schema.specialMusicChanges.id))
      .limit(1)
      .get()
    if (!next) return null
    for (const t of decode(next.rows)) putBack(t.id, t.after, t.before)
    db.update(schema.specialMusicChanges).set({undone: false}).where(eq(schema.specialMusicChanges.id, next.id)).run()
    return {description: next.description}
  })
}

/**
 * Rolls back every Change after `id`, newest first. Itself one Change, so a regretted Restore can be
 * undone. A 404 when `id` is not a current Change.
 */
export function restoreTo(id: number): {description: string} {
  const target = db.select().from(schema.specialMusicChanges).where(eq(schema.specialMusicChanges.id, id)).get()
  if (!target || target.undone) throw new HttpError(404, 'History entry not found')
  const later = db
    .select()
    .from(schema.specialMusicChanges)
    .where(eq(schema.specialMusicChanges.undone, false))
    .orderBy(desc(schema.specialMusicChanges.id))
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
  const reversals = later.map((c) => decode(c.rows))
  const ids = reversals.flat().map((t) => t.id)
  recordSpecialChange(description, {ids}, () => {
    for (const rows of reversals) for (const t of [...rows].reverse()) putBack(t.id, t.before, t.after)
  })
  return {description}
}

/** One page of the History, newest first, with whether undo and redo are possible and which Change is current. */
export function listHistory(
  request: PageRequest = {},
): Page<HistoryEntry> & {canUndo: boolean; canRedo: boolean; currentId: number | null} {
  const limit = pageLimit(request.limit)
  const rows = db
    .select({
      id: schema.specialMusicChanges.id,
      description: schema.specialMusicChanges.description,
      createdAt: schema.specialMusicChanges.createdAt,
      undone: schema.specialMusicChanges.undone,
    })
    .from(schema.specialMusicChanges)
    .where(request.cursor ? lt(schema.specialMusicChanges.id, request.cursor) : undefined)
    .orderBy(desc(schema.specialMusicChanges.id))
    .limit(limit + 1)
    .all()
  const redoable = db
    .select({id: schema.specialMusicChanges.id})
    .from(schema.specialMusicChanges)
    .where(eq(schema.specialMusicChanges.undone, true))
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
