import {and, asc, desc, eq, ne, sql} from 'drizzle-orm'
import fs from 'node:fs'
import path from 'node:path'

import {db, schema} from '../db/index.js'
import {requireAnthropicKey} from '../lib/anthropic-client.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'
import {uploadPath, uploadUrl, urlToDiskPath} from '../lib/uploads.js'
import {parsePrayerSheetPhoto} from './prayer-sheet-ocr.js'

// The Prayer Sheet: editions, their Sundays and entries, the settings and the ministry items. The
// Express router (server/routes/prayer-sheet.ts, /api/prayer-sheet) and the server functions
// (src/lib/server-fns/prayer-sheet.functions.ts) both call these; each returns the response body or
// throws an HttpError with the route's status and message.

type Body = Record<string, unknown>
type Query = Record<string, unknown>

const PHOTOS_SUBDIR = 'prayer-sheets'

// ─── Color assignment ─────────────────────────────────────────────────────────

function sundayOrdinal(dateStr: string): 1 | 2 | 3 | 4 | 5 {
  const d = new Date(dateStr + 'T12:00:00')
  return (Math.ceil(d.getDate() / 7) as 1 | 2 | 3 | 4 | 5) || 1
}

export function colorForDate(settings: typeof schema.prayerSheetSettings.$inferSelect, dateStr: string): string {
  const ord = sundayOrdinal(dateStr)
  const map: Record<1 | 2 | 3 | 4 | 5, string> = {
    1: settings.colorSunday1,
    2: settings.colorSunday2,
    3: settings.colorSunday3,
    4: settings.colorSunday4,
    5: settings.colorSunday5,
  }
  return map[ord]
}

function getSettings() {
  return db.select().from(schema.prayerSheetSettings).where(eq(schema.prayerSheetSettings.id, 1)).get()
}

// Editions are ordered by their newest Sunday, not by id: back-filled sheets get
// high ids but old dates, and must not become the one a new week carries forward.
const latestSundayDate = sql<string>`max(${schema.prayerSheetSundays.sundayDate})`

function latestEdition(excludeId?: number) {
  return db
    .select({editionId: schema.prayerSheetSundays.editionId, latestDate: latestSundayDate})
    .from(schema.prayerSheetSundays)
    .where(excludeId === undefined ? undefined : ne(schema.prayerSheetSundays.editionId, excludeId))
    .groupBy(schema.prayerSheetSundays.editionId)
    .orderBy(desc(latestSundayDate), desc(schema.prayerSheetSundays.editionId))
    .limit(1)
    .get()
}

function editionEndingOn(date: string) {
  return db
    .select({editionId: schema.prayerSheetSundays.editionId})
    .from(schema.prayerSheetSundays)
    .groupBy(schema.prayerSheetSundays.editionId)
    .having(sql`${latestSundayDate} = ${date}`)
    .limit(1)
    .get()
}

// ─── Editions list ────────────────────────────────────────────────────────────

export function listPrayerSheetEditions(query: Query) {
  const page = Math.max(1, Number(query.page) || 1)
  const limit = 25
  const offset = (page - 1) * limit
  const year = query.year ? Number(query.year) : null
  const search = typeof query.search === 'string' ? query.search.trim() : ''

  // Get all editions with sunday date info
  const editionRows = db
    .select({
      id: schema.prayerSheetEditions.id,
      themeColor: schema.prayerSheetEditions.themeColor,
      columnSplit: schema.prayerSheetEditions.columnSplit,
      createdAt: schema.prayerSheetEditions.createdAt,
      updatedAt: schema.prayerSheetEditions.updatedAt,
    })
    .from(schema.prayerSheetEditions)
    .orderBy(desc(schema.prayerSheetEditions.id))
    .all()

  // Attach sunday dates summary to each edition for display / filtering
  const enriched = editionRows.map((edition) => {
    const sundays = db
      .select()
      .from(schema.prayerSheetSundays)
      .where(eq(schema.prayerSheetSundays.editionId, edition.id))
      .orderBy(asc(schema.prayerSheetSundays.sortOrder))
      .all()
    const latestDate = sundays.at(-1)?.sundayDate ?? null
    const sundayCount = sundays.length
    const entryCount = sundays.reduce((sum, s) => {
      const c = db
        .select({count: sql<number>`count(*)`})
        .from(schema.prayerSheetEntries)
        .where(eq(schema.prayerSheetEntries.sundayId, s.id))
        .get()
      return sum + (c?.count ?? 0)
    }, 0)
    return {...edition, latestDate, sundayCount, entryCount}
  })

  enriched.sort((a, b) => (b.latestDate ?? '').localeCompare(a.latestDate ?? '') || b.id - a.id)

  // Filter
  let filtered = enriched
  if (year) filtered = filtered.filter((e) => e.latestDate?.startsWith(String(year)))
  if (search) {
    const q = search.toLowerCase()
    filtered = filtered.filter((e) => e.latestDate?.toLowerCase().includes(q))
  }

  const total = filtered.length
  const items = filtered.slice(offset, offset + limit)
  return {items, total, page, limit}
}

// ─── Edition years (for filter dropdown) ────────────────────────────────────

export function listPrayerSheetEditionYears(): string[] {
  const rows = db
    .select({sundayDate: schema.prayerSheetSundays.sundayDate})
    .from(schema.prayerSheetSundays)
    .orderBy(desc(schema.prayerSheetSundays.sundayDate))
    .all()
  return [...new Set(rows.map((r) => r.sundayDate.slice(0, 4)))].sort((a, b) => Number(b) - Number(a))
}

// ─── Create edition ───────────────────────────────────────────────────────────

export function createPrayerSheetEdition(body: Body) {
  const {newSundayDate} = body as {newSundayDate: string}
  if (!newSundayDate || !/^\d{4}-\d{2}-\d{2}$/.test(newSundayDate)) {
    throw badRequest('newSundayDate (YYYY-MM-DD) required')
  }

  const settings = getSettings()
  if (!settings) throw new HttpError(500, 'Settings not found')

  const themeColor = colorForDate(settings, newSundayDate)

  const edition = db.insert(schema.prayerSheetEditions).values({themeColor, columnSplit: null}).returning().get()

  // Carry forward all sundays from the latest previous edition
  const prevEdition = latestEdition(edition.id)

  if (prevEdition) {
    const prevSundays = db
      .select()
      .from(schema.prayerSheetSundays)
      .where(eq(schema.prayerSheetSundays.editionId, prevEdition.editionId))
      .orderBy(asc(schema.prayerSheetSundays.sortOrder))
      .all()

    for (const prevSunday of prevSundays) {
      const newSunday = db
        .insert(schema.prayerSheetSundays)
        .values({editionId: edition.id, sundayDate: prevSunday.sundayDate, sortOrder: prevSunday.sortOrder})
        .returning()
        .get()

      const prevEntries = db
        .select()
        .from(schema.prayerSheetEntries)
        .where(eq(schema.prayerSheetEntries.sundayId, prevSunday.id))
        .orderBy(asc(schema.prayerSheetEntries.sortOrder))
        .all()

      for (const entry of prevEntries) {
        db.insert(schema.prayerSheetEntries)
          .values({sundayId: newSunday.id, text: entry.text, sortOrder: entry.sortOrder})
          .run()
      }
    }
  }

  // Add the new empty Sunday at the end
  const nextSortOrder = prevEdition
    ? (db
        .select({max: sql<number>`max(sort_order)`})
        .from(schema.prayerSheetSundays)
        .where(eq(schema.prayerSheetSundays.editionId, edition.id))
        .get()?.max ?? -1) + 1
    : 0

  db.insert(schema.prayerSheetSundays)
    .values({editionId: edition.id, sundayDate: newSundayDate, sortOrder: nextSortOrder})
    .run()

  return getFullEdition(edition.id)! // just inserted
}

// ─── Import edition from a photo of a printed sheet ──────────────────────────

/** Read a photo of a printed sheet with Claude and save it as a new edition (a sandbox refusal is a 409). */
export async function importPrayerSheetPhoto(body: Body) {
  requireAnthropicKey()
  const {imageData, mediaType} = body as {imageData?: string; mediaType?: string}
  if (!imageData || !mediaType) throw badRequest('imageData and mediaType required')

  const settings = getSettings()
  if (!settings) throw new HttpError(500, 'Settings not found')

  const today = new Date().toISOString().slice(0, 10)
  const {sundays} = await parsePrayerSheetPhoto(imageData, mediaType, today)
  if (sundays.length === 0) {
    throw new HttpError(422, 'No Sundays found on that photo. Try a clearer shot of the front side.')
  }

  const latestDate = sundays[sundays.length - 1].date
  if (editionEndingOn(latestDate)) {
    throw new HttpError(409, `An edition ending on Sunday ${latestDate} already exists.`)
  }

  const editionId = db.transaction((tx) => {
    const edition = tx
      .insert(schema.prayerSheetEditions)
      .values({themeColor: colorForDate(settings, latestDate), columnSplit: null})
      .returning()
      .get()
    sundays.forEach((s, sundayIdx) => {
      const sunday = tx
        .insert(schema.prayerSheetSundays)
        .values({editionId: edition.id, sundayDate: s.date, sortOrder: sundayIdx})
        .returning()
        .get()
      if (s.entries.length > 0) {
        tx.insert(schema.prayerSheetEntries)
          .values(s.entries.map((text, entryIdx) => ({sundayId: sunday.id, text, sortOrder: entryIdx})))
          .run()
      }
    })
    return edition.id
  })

  const photosDir = uploadPath(PHOTOS_SUBDIR)
  fs.mkdirSync(photosDir, {recursive: true})
  const filename = `edition-${editionId}-${Date.now()}.jpg`
  fs.writeFileSync(path.join(photosDir, filename), Buffer.from(imageData, 'base64'))
  db.update(schema.prayerSheetEditions)
    .set({sourcePhotoPath: uploadUrl(PHOTOS_SUBDIR, filename)})
    .where(eq(schema.prayerSheetEditions.id, editionId))
    .run()

  return getFullEdition(editionId)! // just inserted
}

// ─── Full edition (with sundays + entries) ────────────────────────────────────

function getFullEdition(id: number) {
  const edition = db.select().from(schema.prayerSheetEditions).where(eq(schema.prayerSheetEditions.id, id)).get()
  if (!edition) return null
  const sundays = db
    .select()
    .from(schema.prayerSheetSundays)
    .where(eq(schema.prayerSheetSundays.editionId, id))
    .orderBy(asc(schema.prayerSheetSundays.sortOrder))
    .all()
  const sundaysWithEntries = sundays.map((s) => {
    const entries = db
      .select()
      .from(schema.prayerSheetEntries)
      .where(eq(schema.prayerSheetEntries.sundayId, s.id))
      .orderBy(asc(schema.prayerSheetEntries.sortOrder))
      .all()
    return {...s, entries}
  })
  return {...edition, sundays: sundaysWithEntries}
}

export function getPrayerSheetEdition(id: number) {
  const result = getFullEdition(id)
  if (!result) throw notFound('Edition not found')
  return result
}

// ─── Update edition ───────────────────────────────────────────────────────────

/** PATCH /editions/:id: the edition after the change (null when there is no such edition). */
export function updatePrayerSheetEdition(id: number, body: Body) {
  const {themeColor, columnSplit} = body as {themeColor?: string; columnSplit?: number | null}
  const updates: Partial<typeof schema.prayerSheetEditions.$inferInsert> = {
    updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
  }
  if (themeColor !== undefined) updates.themeColor = themeColor
  if (columnSplit !== undefined) updates.columnSplit = columnSplit
  db.update(schema.prayerSheetEditions).set(updates).where(eq(schema.prayerSheetEditions.id, id)).run()
  return getFullEdition(id)
}

// ─── Delete edition ───────────────────────────────────────────────────────────

export function deletePrayerSheetEdition(id: number): {ok: true} {
  const deleted = db
    .delete(schema.prayerSheetEditions)
    .where(eq(schema.prayerSheetEditions.id, id))
    .returning({sourcePhotoPath: schema.prayerSheetEditions.sourcePhotoPath})
    .get()
  if (deleted?.sourcePhotoPath) fs.rmSync(urlToDiskPath(deleted.sourcePhotoPath), {force: true})
  return {ok: true}
}

// ─── Add Sunday to edition ────────────────────────────────────────────────────

export function addPrayerSheetSunday(editionId: number, body: Body) {
  const {sundayDate} = body as {sundayDate: string}
  if (!sundayDate || !/^\d{4}-\d{2}-\d{2}$/.test(sundayDate)) throw badRequest('sundayDate (YYYY-MM-DD) required')
  const maxSort =
    (db
      .select({max: sql<number>`max(sort_order)`})
      .from(schema.prayerSheetSundays)
      .where(eq(schema.prayerSheetSundays.editionId, editionId))
      .get()?.max ?? -1) + 1

  const sunday = db
    .insert(schema.prayerSheetSundays)
    .values({editionId, sundayDate, sortOrder: maxSort})
    .returning()
    .get()
  return {...sunday, entries: [] as (typeof schema.prayerSheetEntries.$inferSelect)[]}
}

// ─── Delete Sunday ────────────────────────────────────────────────────────────

export function deletePrayerSheetSunday(id: number): {ok: true} {
  db.delete(schema.prayerSheetSundays).where(eq(schema.prayerSheetSundays.id, id)).run()
  return {ok: true}
}

// ─── Entries ─────────────────────────────────────────────────────────────────

export function addPrayerSheetEntry(sundayId: number, body: Body) {
  const {text, sortOrder} = body as {text?: string; sortOrder?: number}
  const maxSort =
    sortOrder ??
    (db
      .select({max: sql<number>`max(sort_order)`})
      .from(schema.prayerSheetEntries)
      .where(eq(schema.prayerSheetEntries.sundayId, sundayId))
      .get()?.max ?? -1) + 1

  return db
    .insert(schema.prayerSheetEntries)
    .values({sundayId, text: text ?? '', sortOrder: maxSort})
    .returning()
    .get()
}

/** PATCH /entries/:id: the entry after the change (undefined when there is no such entry). */
export function updatePrayerSheetEntry(id: number, body: Body) {
  const {text, sortOrder} = body as {text?: string; sortOrder?: number}
  const updates: Partial<typeof schema.prayerSheetEntries.$inferInsert> = {}
  if (text !== undefined) updates.text = text
  if (sortOrder !== undefined) updates.sortOrder = sortOrder
  return db.update(schema.prayerSheetEntries).set(updates).where(eq(schema.prayerSheetEntries.id, id)).returning().get()
}

export function deletePrayerSheetEntry(id: number): {ok: true} {
  db.delete(schema.prayerSheetEntries).where(eq(schema.prayerSheetEntries.id, id)).run()
  return {ok: true}
}

// ─── Reorder ─────────────────────────────────────────────────────────────────

export function reorderPrayerSheetSundays(editionId: number, body: Body) {
  const {orderedIds} = body as {orderedIds: number[]}
  for (let i = 0; i < orderedIds.length; i++) {
    db.update(schema.prayerSheetSundays)
      .set({sortOrder: i})
      .where(eq(schema.prayerSheetSundays.id, orderedIds[i]))
      .run()
  }
  return getFullEdition(editionId)
}

/** Reorder entries within a Sunday (e.g. "Sort A–Z"). */
export function reorderPrayerSheetEntries(sundayId: number, body: Body): {ok: true} {
  const {orderedIds} = body as {orderedIds: number[]}
  if (!Array.isArray(orderedIds) || !orderedIds.every(Number.isInteger)) {
    throw badRequest('orderedIds must be a list of entry ids')
  }
  db.transaction((tx) => {
    orderedIds.forEach((id, i) => {
      tx.update(schema.prayerSheetEntries)
        .set({sortOrder: i})
        .where(and(eq(schema.prayerSheetEntries.id, id), eq(schema.prayerSheetEntries.sundayId, sundayId)))
        .run()
    })
  })
  return {ok: true}
}

// ─── Settings ─────────────────────────────────────────────────────────────────

export function getPrayerSheetSettings() {
  const settings = getSettings()
  if (!settings) throw new HttpError(500, 'Settings row missing')
  return settings
}

/** PATCH /settings: the settings after the change. */
export function updatePrayerSheetSettings(body: Body) {
  const {
    title,
    scriptureText,
    scriptureReference,
    colorSunday1,
    colorSunday2,
    colorSunday3,
    colorSunday4,
    colorSunday5,
  } = body as Partial<typeof schema.prayerSheetSettings.$inferInsert>
  const updates: Partial<typeof schema.prayerSheetSettings.$inferInsert> = {
    updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
  }
  if (title !== undefined) updates.title = title
  if (scriptureText !== undefined) updates.scriptureText = scriptureText
  if (scriptureReference !== undefined) updates.scriptureReference = scriptureReference
  if (colorSunday1 !== undefined) updates.colorSunday1 = colorSunday1
  if (colorSunday2 !== undefined) updates.colorSunday2 = colorSunday2
  if (colorSunday3 !== undefined) updates.colorSunday3 = colorSunday3
  if (colorSunday4 !== undefined) updates.colorSunday4 = colorSunday4
  if (colorSunday5 !== undefined) updates.colorSunday5 = colorSunday5
  db.update(schema.prayerSheetSettings).set(updates).where(eq(schema.prayerSheetSettings.id, 1)).run()
  return getSettings()
}

// ─── Ministry items ───────────────────────────────────────────────────────────

export function listPrayerSheetMinistryItems() {
  return db.select().from(schema.prayerSheetMinistryItems).orderBy(asc(schema.prayerSheetMinistryItems.sortOrder)).all()
}

/** PUT /ministry-items: the body is the whole list (an array), which replaces the stored one. */
export function replacePrayerSheetMinistryItems(body: unknown) {
  const items = body as Array<{id?: number; text: string; bold: boolean; sortOrder: number}>
  db.delete(schema.prayerSheetMinistryItems).run()
  if (items.length > 0) {
    db.insert(schema.prayerSheetMinistryItems)
      .values(items.map((item, i) => ({text: item.text, bold: item.bold, sortOrder: item.sortOrder ?? i})))
      .run()
  }
  return listPrayerSheetMinistryItems()
}
