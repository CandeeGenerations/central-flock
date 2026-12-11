import {and, asc, desc, eq, inArray, like, or, sql} from 'drizzle-orm'
import fs from 'fs'
import path from 'path'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import type {PageRequest} from '../lib/paged.js'
import {uploadPath, uploadUrl, urlToDiskPath} from '../lib/uploads.js'
import {findForSpecialMusic} from './double-booking.js'
import {listHistory, recordSpecialChange, redo, restoreTo, undo} from './special-music-history.js'
import {computeRepeatWarnings} from './specials-repeat.js'
import {extractFromYoutube} from './youtube-extract.js'

// Special Music: the list, one special, create/update/delete, mark reviewed, sheet music, the YouTube
// extraction, repeat warnings and the Person/Hymn cross-links. Served by the server functions
// in src/lib/server-fns/specials.functions.ts. Expected failures throw HttpError with the status and
// message /api answered with.
//
// Sheet music arrives as base64 in a JSON body (no multipart), so its upload is a server function
// too; the files are served from /uploads/special-music like every other upload.

export type SpecialType = 'solo' | 'duet' | 'trio' | 'group' | 'instrumental' | 'other'
export type SpecialStatus = 'will_perform' | 'needs_review' | 'performed'

const SPECIAL_TYPES: SpecialType[] = ['solo', 'duet', 'trio', 'group', 'instrumental', 'other']

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

/** A new special's status: future dates will perform; a past date keeps a prior status or needs review. */
export function deriveStatusFromDate(date: string, prior?: SpecialStatus, today = todayIso()): SpecialStatus {
  if (date > today) return 'will_perform'
  return prior ?? 'needs_review'
}

function statusOrder() {
  // ORDER BY needs_review first, then will_perform, then performed; date desc within each.
  return sql`CASE ${schema.specialMusic.status}
    WHEN 'needs_review' THEN 0
    WHEN 'will_perform' THEN 1
    WHEN 'performed' THEN 2
    ELSE 3 END`
}

type SpecialRow = typeof schema.specialMusic.$inferSelect

/** A Special in History's plain words: "“Amazing Grace” on Jan 10 (Sunday AM)". */
export function describeSpecial(
  row: Pick<SpecialRow, 'date' | 'serviceTimeId' | 'serviceLabel' | 'songTitle' | 'type'>,
) {
  const service = row.serviceTimeId
    ? db
        .select({name: schema.serviceTimes.name})
        .from(schema.serviceTimes)
        .where(eq(schema.serviceTimes.id, row.serviceTimeId))
        .get()?.name
    : row.serviceLabel
  const day = new Date(`${row.date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const what = row.songTitle ? `“${row.songTitle}”` : `the ${row.type}`
  return `${what} on ${day}${service ? ` (${service})` : ''}`
}

export type PerformerEntry = {
  personId: number
  ordering: number
  firstName: string | null
  lastName: string | null
}

function attachPerformers(rows: SpecialRow[]): (SpecialRow & {performers: PerformerEntry[]})[] {
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const performerRows = db
    .select({
      specialMusicId: schema.specialMusicPerformers.specialMusicId,
      personId: schema.specialMusicPerformers.personId,
      ordering: schema.specialMusicPerformers.ordering,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
    })
    .from(schema.specialMusicPerformers)
    .innerJoin(schema.people, eq(schema.specialMusicPerformers.personId, schema.people.id))
    .where(inArray(schema.specialMusicPerformers.specialMusicId, ids))
    .orderBy(
      asc(schema.specialMusicPerformers.specialMusicId),
      asc(schema.specialMusicPerformers.ordering),
      asc(schema.people.lastName),
      asc(schema.people.firstName),
    )
    .all()
  const byId = new Map<number, PerformerEntry[]>()
  for (const p of performerRows) {
    const list = byId.get(p.specialMusicId) ?? []
    list.push({personId: p.personId, ordering: p.ordering, firstName: p.firstName, lastName: p.lastName})
    byId.set(p.specialMusicId, list)
  }
  return rows.map((r) => ({...r, performers: byId.get(r.id) ?? []}))
}

/** A comma-separated query value (or repeated values), as the list routes read it. */
export function parseList(value: unknown): string[] {
  if (typeof value === 'string') return value.split(',').filter(Boolean)
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string')
  return []
}

type Query = Record<string, unknown>

/** GET /api/specials */
export function listSpecials(query: Query) {
  const status = parseList(query.status)
  const serviceTimeIds = parseList(query.serviceTimeId).map(Number).filter(Number.isInteger)
  const type = parseList(query.type)
  const q = typeof query.q === 'string' ? query.q.trim() : ''

  const whereClauses = [
    status.length > 0 ? inArray(schema.specialMusic.status, status as SpecialStatus[]) : undefined,
    serviceTimeIds.length > 0 ? inArray(schema.specialMusic.serviceTimeId, serviceTimeIds) : undefined,
    type.length > 0 ? inArray(schema.specialMusic.type, type as SpecialType[]) : undefined,
    q ? like(schema.specialMusic.songTitle, `%${q}%`) : undefined,
  ].filter(Boolean)

  let rows = db
    .select()
    .from(schema.specialMusic)
    .where(whereClauses.length > 0 ? and(...whereClauses) : undefined)
    .orderBy(statusOrder(), desc(schema.specialMusic.date))
    .all()

  // If there's a query, also include matches by performer name (post-filter).
  if (q) {
    const lq = q.toLowerCase()
    const matchedByPerformerIds = db
      .select({specialMusicId: schema.specialMusicPerformers.specialMusicId})
      .from(schema.specialMusicPerformers)
      .innerJoin(schema.people, eq(schema.specialMusicPerformers.personId, schema.people.id))
      .where(or(like(schema.people.firstName, `%${q}%`), like(schema.people.lastName, `%${q}%`)))
      .all()
    const performerHitIds = new Set(matchedByPerformerIds.map((r) => r.specialMusicId))
    const guestHits = db
      .select({id: schema.specialMusic.id, guestPerformers: schema.specialMusic.guestPerformers})
      .from(schema.specialMusic)
      .all()
      .filter((r) => {
        try {
          const arr = JSON.parse(r.guestPerformers) as unknown
          return Array.isArray(arr) && arr.some((n) => typeof n === 'string' && n.toLowerCase().includes(lq))
        } catch {
          return false
        }
      })
      .map((r) => r.id)

    const extraIds = new Set([...performerHitIds, ...guestHits])
    // Merge: existing rows already match song_title; add any extra by id.
    const existingIds = new Set(rows.map((r) => r.id))
    const missing = [...extraIds].filter((id) => !existingIds.has(id))
    if (missing.length > 0) {
      const extra = db
        .select()
        .from(schema.specialMusic)
        .where(
          and(
            inArray(schema.specialMusic.id, missing),
            status.length > 0 ? inArray(schema.specialMusic.status, status as SpecialStatus[]) : undefined,
            serviceTimeIds.length > 0 ? inArray(schema.specialMusic.serviceTimeId, serviceTimeIds) : undefined,
            type.length > 0 ? inArray(schema.specialMusic.type, type as SpecialType[]) : undefined,
          ),
        )
        .all()
      rows = [...rows, ...extra]
    }
  }

  return attachPerformers(rows)
}

function findSpecial(id: number): SpecialRow {
  const row = db.select().from(schema.specialMusic).where(eq(schema.specialMusic.id, id)).get()
  if (!row) throw new HttpError(404, 'Special not found')
  return row
}

function withPerformers(id: number) {
  // findSpecial, not a bare read: the special can be deleted between the write and this re-read.
  return attachPerformers([findSpecial(id)])[0]
}

/** GET /api/specials/:id: with its hymn and (advisory, derived live) double bookings. See docs/adr/0026. */
export function getSpecial(id: number) {
  const row = findSpecial(id)
  const [withPerf] = attachPerformers([row])
  let hymn: typeof schema.hymns.$inferSelect | null = null
  if (row.hymnId != null) {
    hymn = db.select().from(schema.hymns).where(eq(schema.hymns.id, row.hymnId)).get() ?? null
  }
  return {...withPerf, hymn, doubleBookings: findForSpecialMusic([row.id])}
}

export type CreateSpecialBody = {
  date: string
  // null = a one-off service carrying its own serviceLabel. See docs/adr/0025.
  serviceTimeId: number | null
  serviceLabel?: string | null
  // Nullable: Special Music schedule cells can be created as
  // scheduled-but-unsung placeholders (no song yet). See ADR 0006.
  songTitle?: string | null
  hymnId?: number | null
  songArranger?: string | null
  songWriter?: string | null
  type: SpecialType
  occasion?: string | null
  performerIds?: number[]
  guestPerformers?: string[]
  youtubeUrl?: string | null
  notes?: string | null
}

/** The create body, or the 400 message POST /api/specials answered with. */
export function validateCreate(body: unknown): CreateSpecialBody | string {
  if (!body || typeof body !== 'object') return 'Body required'
  const b = body as Record<string, unknown>
  if (typeof b.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return 'date must be YYYY-MM-DD'
  if (b.serviceTimeId !== null && !Number.isInteger(b.serviceTimeId)) return 'serviceTimeId must be an id or null'
  if (b.serviceTimeId === null && !(typeof b.serviceLabel === 'string' && b.serviceLabel.trim()))
    return 'a one-off service needs a serviceLabel'
  if (b.songTitle !== undefined && b.songTitle !== null && typeof b.songTitle !== 'string')
    return 'songTitle must be a string or null'
  if (typeof b.type !== 'string') return 'type required'
  if (!SPECIAL_TYPES.includes(b.type as SpecialType)) return 'invalid type'
  return b as CreateSpecialBody
}

type PerformerOverride = {personId: number; displayFirstNameOnly: boolean | null; displayName?: string | null}

function overrideMap(overrides: unknown) {
  const map = new Map<number, {displayFirstNameOnly: boolean | null; displayName: string | null}>()
  if (Array.isArray(overrides)) {
    for (const o of overrides as PerformerOverride[]) {
      if (typeof o?.personId === 'number')
        map.set(o.personId, {displayFirstNameOnly: o.displayFirstNameOnly ?? null, displayName: o.displayName ?? null})
    }
  }
  return map
}

function insertPerformers(specialMusicId: number, personIds: number[], overrides: unknown): void {
  const map = overrideMap(overrides)
  db.insert(schema.specialMusicPerformers)
    .values(
      personIds.map((pid, idx) => ({
        specialMusicId,
        personId: pid,
        ordering: idx,
        displayFirstNameOnly: map.get(pid)?.displayFirstNameOnly ?? null,
        displayName: map.get(pid)?.displayName ?? null,
      })),
    )
    .run()
}

/** POST /api/specials (201). */
export function createSpecial(body: unknown) {
  const parsed = validateCreate(body)
  if (typeof parsed === 'string') throw new HttpError(400, parsed)
  const status = deriveStatusFromDate(parsed.date)
  const guests = parsed.guestPerformers ?? []
  return recordSpecialChange(
    (created) => `Added ${describeSpecial(created)}`,
    {created: (created) => [created.id]},
    () => insertSpecial(parsed, status, guests, body),
  )
}

function insertSpecial(parsed: CreateSpecialBody, status: SpecialStatus, guests: string[], body: unknown) {
  const inserted = db
    .insert(schema.specialMusic)
    .values({
      date: parsed.date,
      serviceTimeId: parsed.serviceTimeId,
      serviceLabel: parsed.serviceLabel ?? null,
      songTitle: parsed.songTitle?.trim() ? parsed.songTitle.trim() : null,
      hymnId: parsed.hymnId ?? null,
      songArranger: parsed.songArranger ?? null,
      songWriter: parsed.songWriter ?? null,
      type: parsed.type,
      status,
      occasion: parsed.occasion ?? null,
      guestPerformers: JSON.stringify(guests),
      youtubeUrl: parsed.youtubeUrl ?? null,
      notes: parsed.notes ?? null,
    })
    .returning()
    .get()

  if (parsed.performerIds && parsed.performerIds.length > 0) {
    insertPerformers(inserted.id, parsed.performerIds, (body as {performerOverrides?: unknown}).performerOverrides)
  }

  return attachPerformers([inserted])[0]
}

/** PATCH /api/specials/:id */
export function updateSpecial(id: number, body: unknown) {
  const existing = findSpecial(id)
  return recordSpecialChange(`Edited ${describeSpecial(existing)}`, {ids: [id]}, () => applySpecialUpdate(id, body))
}

function applySpecialUpdate(id: number, body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>
  const updates: Partial<typeof schema.specialMusic.$inferInsert> = {}

  if (typeof b.date === 'string') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) throw new HttpError(400, 'date must be YYYY-MM-DD')
    updates.date = b.date
    // If the new date is in the future, force will_perform regardless of prior status.
    if (b.date > todayIso()) updates.status = 'will_perform'
  }
  if ('serviceTimeId' in b) updates.serviceTimeId = (b.serviceTimeId as number | null) ?? null
  if ('serviceLabel' in b) updates.serviceLabel = (b.serviceLabel as string | null) ?? null
  if ('songTitle' in b) updates.songTitle = (b.songTitle as string | null) ?? null
  if ('hymnId' in b) updates.hymnId = (b.hymnId as number | null) ?? null
  if ('songArranger' in b) updates.songArranger = (b.songArranger as string | null) ?? null
  if ('songWriter' in b) updates.songWriter = (b.songWriter as string | null) ?? null
  if (typeof b.type === 'string') updates.type = b.type as SpecialType
  if (typeof b.status === 'string') updates.status = b.status as SpecialStatus
  if ('occasion' in b) updates.occasion = (b.occasion as string | null) ?? null
  if (Array.isArray(b.guestPerformers)) updates.guestPerformers = JSON.stringify(b.guestPerformers)
  if ('youtubeUrl' in b) updates.youtubeUrl = (b.youtubeUrl as string | null) ?? null
  if ('notes' in b) updates.notes = (b.notes as string | null) ?? null

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = sql`(datetime('now'))` as unknown as string
    db.update(schema.specialMusic).set(updates).where(eq(schema.specialMusic.id, id)).run()
  }

  if (Array.isArray(b.performerIds)) {
    const cleanIds = (b.performerIds as unknown[]).filter((x): x is number => typeof x === 'number')
    db.delete(schema.specialMusicPerformers).where(eq(schema.specialMusicPerformers.specialMusicId, id)).run()
    if (cleanIds.length > 0) insertPerformers(id, cleanIds, b.performerOverrides)
  }

  return withPerformers(id)
}

/** POST /api/specials/:id/mark-reviewed */
export function markSpecialReviewed(id: number) {
  const existing = findSpecial(id)
  if (existing.status !== 'needs_review') {
    throw new HttpError(409, `Cannot mark reviewed from status '${existing.status}'`)
  }
  return recordSpecialChange(`Marked ${describeSpecial(existing)} performed`, {ids: [id]}, () => {
    db.update(schema.specialMusic)
      .set({status: 'performed', updatedAt: sql`(datetime('now'))`})
      .where(eq(schema.specialMusic.id, id))
      .run()
    return withPerformers(id)
  })
}

function removeSheetMusicFile(sheetMusicPath: string | null): void {
  if (!sheetMusicPath) return
  try {
    fs.unlinkSync(urlToDiskPath(sheetMusicPath))
  } catch {
    /* ignore */
  }
}

/** DELETE /api/specials/:id: one undoable History Change; its sheet music file is kept for the undo. */
export function deleteSpecial(id: number): {success: true} {
  const existing = findSpecial(id)
  // The sheet stays on disk: undoing the delete brings the Special back with it (History skips files).
  recordSpecialChange(`Deleted ${describeSpecial(existing)}`, {ids: [id]}, () => {
    db.delete(schema.specialMusic).where(eq(schema.specialMusic.id, id)).run()
  })
  return {success: true}
}

/** The stored file name for an uploaded sheet: `<id>-<time>-<safe stem><ext>`. */
export function sheetMusicFileName(id: number, fileName: string, now = Date.now()): string {
  const ext = path.extname(fileName) || ''
  const safeStem = path.basename(fileName, ext).replace(/[^a-zA-Z0-9_-]+/g, '_')
  return `${id}-${now}-${safeStem}${ext}`
}

/** POST /api/specials/:id/sheet-music: `fileData` is base64, with or without a data: URL prefix. */
export function uploadSpecialSheetMusic(id: number, body: {fileName?: string; fileData?: string} | undefined) {
  const existing = findSpecial(id)
  const {fileName, fileData} = body ?? {}
  if (!fileName || !fileData) throw new HttpError(400, 'fileName and fileData are required')
  // Drop existing file if any.
  removeSheetMusicFile(existing.sheetMusicPath)
  const dir = uploadPath('special-music')
  fs.mkdirSync(dir, {recursive: true})
  const finalName = sheetMusicFileName(id, fileName)
  const base64 = fileData.includes(',') ? fileData.split(',')[1] : fileData
  fs.writeFileSync(path.join(dir, finalName), Buffer.from(base64, 'base64'))
  const url = uploadUrl('special-music', finalName)
  db.update(schema.specialMusic)
    .set({sheetMusicPath: url, updatedAt: sql`(datetime('now'))`})
    .where(eq(schema.specialMusic.id, id))
    .run()
  return {sheetMusicPath: url}
}

/** DELETE /api/specials/:id/sheet-music */
export function removeSpecialSheetMusic(id: number): {success: true} {
  const existing = findSpecial(id)
  removeSheetMusicFile(existing.sheetMusicPath)
  db.update(schema.specialMusic)
    .set({sheetMusicPath: null, updatedAt: sql`(datetime('now'))`})
    .where(eq(schema.specialMusic.id, id))
    .run()
  return {success: true}
}

/**
 * POST /api/specials/from-youtube: pure extraction, no database write. Any failure, a sandbox
 * refusal included, answers 400 with its message, as the route did.
 */
export async function extractSpecialFromYoutube(body: {url?: unknown} | undefined) {
  const {url} = body ?? {}
  if (!url || typeof url !== 'string') throw new HttpError(400, 'url is required')
  try {
    return await extractFromYoutube(url)
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : 'Extraction failed')
  }
}

/** GET /api/specials/repeat-warnings/check */
export function checkSpecialRepeatWarnings(query: Query) {
  const songTitle = typeof query.songTitle === 'string' ? query.songTitle : undefined
  const hymnIdRaw = query.hymnId
  const hymnId = typeof hymnIdRaw === 'string' && hymnIdRaw ? Number(hymnIdRaw) : null
  const performerIds = parseList(query.performerIds).map(Number).filter(Number.isFinite)
  const excludeRaw = query.excludeSpecialId
  const excludeSpecialId = typeof excludeRaw === 'string' && excludeRaw ? Number(excludeRaw) : undefined
  return computeRepeatWarnings({songTitle, hymnId, performerIds, excludeSpecialId})
}

/** GET /api/specials/by-person/:personId: the Person detail cross-link. */
export function listSpecialsByPerson(personId: number) {
  const ids = db
    .select({id: schema.specialMusicPerformers.specialMusicId})
    .from(schema.specialMusicPerformers)
    .where(eq(schema.specialMusicPerformers.personId, personId))
    .all()
    .map((r) => r.id)
  if (ids.length === 0) return []
  const rows = db
    .select()
    .from(schema.specialMusic)
    .where(inArray(schema.specialMusic.id, ids))
    .orderBy(desc(schema.specialMusic.date))
    .all()
  return attachPerformers(rows)
}

/** GET /api/specials/by-hymn/:hymnId: the Hymn detail cross-link. */
export function listSpecialsByHymn(hymnId: number) {
  const rows = db
    .select()
    .from(schema.specialMusic)
    .where(eq(schema.specialMusic.hymnId, hymnId))
    .orderBy(desc(schema.specialMusic.date))
    .all()
  return attachPerformers(rows)
}

// ─── History (docs/adr/0047) ─────────────────────────────────────────────────

/** One page of the Special Music History, newest first. */
export function getSpecialMusicHistory(request: PageRequest = {}) {
  return listHistory(request)
}

export function undoSpecialMusic(): {description: string} {
  const done = undo()
  if (!done) throw new HttpError(409, 'Nothing to undo')
  return done
}

export function redoSpecialMusic(): {description: string} {
  const done = redo()
  if (!done) throw new HttpError(409, 'Nothing to redo')
  return done
}

/** Roll back every Change after this one. */
export function restoreSpecialMusic(id: number): {description: string} {
  return restoreTo(id)
}
