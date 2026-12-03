import {and, desc, eq} from 'drizzle-orm'
import fs from 'node:fs'

import {rowsToLines} from '../../src/lib/music-scan-rows.js'
import type {MusicScan, MusicScanListItem, ScanProposal, ScanServicePatch} from '../../src/lib/music-scan-types.js'
import {type HymnBook, addDays, serviceDateFor} from '../../src/lib/music-schedule-core.js'
import {db, schema} from '../db/index.js'
import {resolveReference} from '../lib/bible-text.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'
import {uploadPath, uploadUrl, urlToDiskPath} from '../lib/uploads.js'
import {
  type ScanContext,
  type UsualLine,
  buildProposal,
  rowsFromSides,
  weekStartOf,
} from './music-schedule-scan-process.js'
import {type ScanPhoto, transcribeSchedulePhotos} from './music-schedule-scan.js'
import {
  WeekExistsError,
  boothLinesFor,
  copyForwardSource,
  createWeek,
  linesFor,
  readDefaultOrders,
  readHeadings,
  replaceLines,
  servicesFor,
} from './music-schedule-store.js'

// Schedule Scan: photos of the pastor's pages in, a reviewable proposal out, and
// the week created only on apply. See CONTEXT.md → Schedule Scan. The Express router
// (server/routes/music-schedule-scans.ts, /api/schedules/music/scans) and the server functions
// (src/lib/server-fns/music-scans.functions.ts) both call these; each returns the response body or
// throws an HttpError with the route's status and message.

type Body = Record<string, unknown>

const SCAN_DIR = 'music-scans'
const MEDIA_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])
/** How long photos stay after the week's Wednesday. */
const KEEP_PHOTOS_DAYS = 30

/** The status the route answers with when Claude couldn't read the photos (a sandbox refusal too). */
export const SCAN_READ_FAILED_STATUS = 502

function scanRow(id: number) {
  return db.select().from(schema.musicScheduleScans).where(eq(schema.musicScheduleScans.id, id)).get()
}

type LegacyService = ScanProposal['services'][number] & {orderMode?: 'scanned' | 'usual'; removedLines?: string[]}

/** Parse a stored proposal, giving one saved before per-row review its rows. */
export function readProposal(result: string): ScanProposal {
  const proposal = JSON.parse(result) as ScanProposal
  for (const s of proposal.services as LegacyService[]) {
    if (s.rows) continue
    const active = s.orderMode === 'usual' ? s.usualLines : s.scannedLines
    s.rows = rowsFromSides(s.usualLines, s.scannedLines)
    // Flags pointed into the order that was active; re-point them at the row holding that line.
    for (const f of s.flags) {
      if (f.lineIndex == null) continue
      const line = active[f.lineIndex]
      const at = s.rows.findIndex((r) => r.sheet === line || r.usual === line)
      f.lineIndex = at < 0 ? undefined : at
    }
    delete s.orderMode
    delete s.removedLines
  }
  return proposal
}

function toScan(row: NonNullable<ReturnType<typeof scanRow>>): MusicScan {
  const proposal = readProposal(row.result)
  const headings = readHeadings()
  const existing = proposal.existingWeekId ? servicesFor(proposal.existingWeekId) : []
  for (const s of proposal.services) {
    const configured = headings[String(s.serviceTimeId)]
    s.musicHeading = configured?.music || s.name
    s.boothHeading = configured?.booth || s.name
    const inWeek = existing.find((e) => e.serviceTimeId === s.serviceTimeId)
    const source = inWeek ? null : copyForwardSource(s.serviceTimeId, proposal.weekStart)
    const fromId = inWeek?.id ?? source?.id
    // Create week carries these forward with highlights cleared — see createWeek.
    s.boothLines = fromId ? boothLinesFor(fromId).map((bl) => (inWeek ? bl : {...bl, highlight: false})) : []
  }
  return {
    id: row.id,
    status: row.status,
    photos: JSON.parse(row.photos) as string[],
    musicScheduleId: row.musicScheduleId,
    proposal,
  }
}

function lookupHymn(book: HymnBook, number: number) {
  return (
    db
      .select({id: schema.hymns.id, title: schema.hymns.title})
      .from(schema.hymns)
      .where(and(eq(schema.hymns.book, book), eq(schema.hymns.number, number)))
      .get() ?? null
  )
}

function stripLine(l: ReturnType<typeof linesFor>[number]): UsualLine {
  const {id: _id, sortOrder: _s, highlight: _h, boothHighlight: _b, ...rest} = l
  return rest
}

/** The order each service would get — this week's current lines, or what copy-forward would produce. */
function usualLinesResolver(weekStart: string, existingWeekId: number | null): ScanContext['usualLinesFor'] {
  const existing = existingWeekId != null ? servicesFor(existingWeekId) : []
  const defaults = readDefaultOrders()
  return (serviceTimeId) => {
    if (existingWeekId != null) {
      const s = existing.find((e) => e.serviceTimeId === serviceTimeId)
      return s ? linesFor(s.id).map(stripLine) : []
    }
    const source = copyForwardSource(serviceTimeId, weekStart)
    if (source) {
      // Copy-forward clears songs unless sticky (ADR 0022).
      return linesFor(source.id).map((l) =>
        l.sticky
          ? stripLine(l)
          : {...stripLine(l), hymnId: null, hymnBook: null, hymnNumber: null, hymnTitle: null, freeSongTitle: null},
      )
    }
    return (defaults[String(serviceTimeId)] ?? []).map((t): UsualLine => ({
      kind: (t.kind as UsualLine['kind']) ?? 'prose',
      role: (t.role as UsualLine['role']) ?? 'plain',
      hymnId: null,
      hymnBook: null,
      hymnNumber: null,
      hymnTitle: null,
      freeSongTitle: null,
      suffix: t.suffix ?? '',
      leftText: t.leftText ?? '',
      text: t.text ?? '',
      merged: t.merged ?? null,
      align: (t.align as UsualLine['align']) ?? null,
      bold: t.bold ?? null,
      italic: !!t.italic,
      sticky: !!t.sticky,
      booth: (t.booth as UsualLine['booth']) ?? 'auto',
      boothLabel: t.boothLabel ?? '',
      boothNote: t.boothNote ?? '',
      musicSheet: t.musicSheet ?? true,
      noteColumn: (t.noteColumn as UsualLine['noteColumn']) ?? 'all',
      boothOneLine: !!t.boothOneLine,
    }))
  }
}

function deletePhotos(urls: string[]) {
  for (const url of urls) {
    try {
      fs.unlinkSync(urlToDiskPath(url))
    } catch {
      /* already gone */
    }
  }
}

/**
 * Photos must be 1–6 image data URLs (400 otherwise). Returns the photos split into media type and
 * base64 data.
 */
export function parseScanPhotos(raw: unknown): ScanPhoto[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > 6) throw badRequest('photos must be 1–6 image data URLs')
  const photos: ScanPhoto[] = []
  for (const p of raw) {
    const m = String(p).match(/^data:(image\/[a-z]+);base64,(.+)$/)
    if (!m || !MEDIA_TYPES.has(m[1])) throw badRequest('Each photo must be a JPEG, PNG, GIF or WebP data URL')
    photos.push({mediaType: m[1] as ScanPhoto['mediaType'], data: m[2]})
  }
  return photos
}

/* ------------------------------------------------------------------ scan */

/**
 * POST / (201): save the photos, read them with Claude, build the proposal. A failed read (a sandbox
 * refusal too) removes the photos and answers 502 "Couldn’t read the photos: …"; no date read, 422.
 */
export async function createMusicScan(body: Body) {
  const photos = parseScanPhotos((body as {photos?: unknown}).photos)

  // Save first, so a failed read still leaves the photos to retry from.
  fs.mkdirSync(uploadPath(SCAN_DIR), {recursive: true})
  const stamp = Date.now()
  const urls = photos.map((p, i) => {
    const ext = p.mediaType.split('/')[1].replace('jpeg', 'jpg')
    const file = `scan-${stamp}-${i + 1}.${ext}`
    fs.writeFileSync(uploadPath(SCAN_DIR, file), Buffer.from(p.data, 'base64'))
    return uploadUrl(SCAN_DIR, file)
  })

  let transcription
  try {
    transcription = await transcribeSchedulePhotos(photos, new Date().toISOString().slice(0, 10))
  } catch (err) {
    deletePhotos(urls)
    throw new HttpError(
      SCAN_READ_FAILED_STATUS,
      `Couldn’t read the photos: ${err instanceof Error ? err.message : String(err)}`,
    )
  }

  const weekStart = weekStartOf(transcription)
  if (!weekStart) {
    deletePhotos(urls)
    throw new HttpError(422, 'Couldn’t read a date on the pages — retake the photos with the dates in view')
  }

  const existingWeekId =
    db.select().from(schema.musicSchedules).where(eq(schema.musicSchedules.weekStart, weekStart)).get()?.id ?? null
  const proposal = buildProposal(
    transcription,
    {
      serviceTimes: db.select().from(schema.serviceTimes).where(eq(schema.serviceTimes.active, true)).all(),
      usualLinesFor: usualLinesResolver(weekStart, existingWeekId),
      lookupHymn,
      checkReference: (ref) => {
        const r = resolveReference(ref)
        return r.ok ? {ok: true, canonical: r.canonical} : {ok: false}
      },
      existingWeekId,
    },
    weekStart,
  )

  const row = db
    .insert(schema.musicScheduleScans)
    .values({
      weekStart,
      status: 'unfinished',
      photos: JSON.stringify(urls),
      result: JSON.stringify(proposal),
      photosExpireOn: addDays(serviceDateFor(weekStart, 3), KEEP_PHOTOS_DAYS),
    })
    .returning()
    .get()

  return {id: row.id, weekStart, summary: proposal.summary}
}

export function listMusicScans(): MusicScanListItem[] {
  const rows = db
    .select()
    .from(schema.musicScheduleScans)
    .where(eq(schema.musicScheduleScans.status, 'unfinished'))
    .orderBy(desc(schema.musicScheduleScans.createdAt), desc(schema.musicScheduleScans.id))
    .all()
  return rows.map((r): MusicScanListItem => {
    const proposal = JSON.parse(r.result) as Partial<ScanProposal>
    return {
      id: r.id,
      status: r.status,
      weekStart: r.weekStart,
      createdAt: r.createdAt,
      photos: JSON.parse(r.photos) as string[],
      summary: proposal.summary ?? null,
    }
  })
}

export function getMusicScan(id: number): MusicScan {
  const row = scanRow(id)
  if (!row) throw notFound('Scan not found')
  return toScan(row)
}

/** Store the reviewer's choices on the proposal. */
export function updateMusicScan(id: number, body: Body): MusicScan {
  const row = scanRow(id)
  if (!row) throw notFound('Scan not found')
  if (row.status !== 'unfinished') throw new HttpError(409, 'This scan has already been applied or discarded')
  const patches = (body as {services?: ScanServicePatch[]}).services
  if (!Array.isArray(patches)) throw badRequest('services[] is required')
  const proposal = readProposal(row.result)
  for (const p of patches) {
    const s = proposal.services.find((x) => x.serviceTimeId === Number(p.serviceTimeId))
    if (!s) continue
    if (p.standalone !== undefined) s.standalone = Boolean(p.standalone)
    if (p.occasion !== undefined) s.occasion = String(p.occasion)
    if (p.title !== undefined) s.title = String(p.title)
    if (p.text !== undefined) s.text = String(p.text)
    if (Array.isArray(p.rows)) s.rows = p.rows
  }
  proposal.summary.toCheck = proposal.services.reduce((n, s) => n + s.flags.length, 0)
  db.update(schema.musicScheduleScans)
    .set({result: JSON.stringify(proposal), updatedAt: new Date().toISOString()})
    .where(eq(schema.musicScheduleScans.id, row.id))
    .run()
  return toScan(scanRow(row.id)!)
}

/** Create the week (or use the existing one) and write the reviewed proposal into it. */
export function applyMusicScan(id: number): {weekId: number} {
  const row = scanRow(id)
  if (!row) throw notFound('Scan not found')
  if (row.status !== 'unfinished') {
    throw new HttpError(409, 'This scan has already been applied or discarded', {weekId: row.musicScheduleId})
  }
  const proposal = readProposal(row.result)

  try {
    const weekId = db.transaction(() => {
      const weekId = proposal.existingWeekId ?? createWeek(proposal.weekStart).weekId
      const services = servicesFor(weekId)
      for (const p of proposal.services) {
        const target = services.find((s) => s.serviceTimeId === p.serviceTimeId)
        if (!target) continue
        replaceLines(
          target.id,
          rowsToLines(p.rows).map(({status: _status, hymnBook: _b, hymnNumber: _n, hymnTitle: _t, ...l}) => l),
        )
        db.update(schema.musicScheduleServices)
          .set({title: p.title, scripture: p.text, occasion: p.occasion, standalone: p.standalone})
          .where(eq(schema.musicScheduleServices.id, target.id))
          .run()
      }
      db.update(schema.musicScheduleScans)
        .set({musicScheduleId: weekId, status: 'applied', updatedAt: new Date().toISOString()})
        .where(eq(schema.musicScheduleScans.id, row.id))
        .run()
      return weekId
    })
    return {weekId}
  } catch (err) {
    if (err instanceof WeekExistsError) {
      throw new HttpError(409, 'That week was created after this scan — open it and scan again', {weekId: err.weekId})
    }
    throw err
  }
}

/** DELETE /:id (204): discard the scan and its photos. */
export function discardMusicScan(id: number): void {
  const row = scanRow(id)
  if (!row) throw notFound('Scan not found')
  if (row.status === 'applied') throw new HttpError(409, 'An applied scan belongs to its week')
  deletePhotos(JSON.parse(row.photos) as string[])
  db.update(schema.musicScheduleScans)
    .set({status: 'discarded', photos: '[]', updatedAt: new Date().toISOString()})
    .where(eq(schema.musicScheduleScans.id, row.id))
    .run()
}
