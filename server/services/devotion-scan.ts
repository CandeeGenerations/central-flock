import {desc, eq, sql} from 'drizzle-orm'
import fs from 'fs'
import path from 'path'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {uploadPath, uploadUrl, urlToDiskPath} from '../lib/uploads.js'
import {describeTouched, recordDevotionChange} from './devotion-history.js'
import {parseDevotionImage} from './devotion-ocr.js'
import {nextGuestNumber} from './devotion-records.js'
import {type ValidatableDevotion, validateParsedDevotions} from './devotion-scan-validation.js'

// Scanning a handwritten devotion sheet: saved scan drafts (with the sheet's image under
// /uploads/scan-images), the Claude Vision read, re-validation, and the import. Served by
// the server functions in src/lib/server-fns/devotions.functions.ts.

const SCAN_IMAGES_DIR = uploadPath('scan-images')

/** Delete scan images no draft points at any more. Runs at start-up. */
export function cleanupOrphanedScanImages(): {deleted: number; kept: number} {
  if (!fs.existsSync(SCAN_IMAGES_DIR)) return {deleted: 0, kept: 0}

  const files = fs.readdirSync(SCAN_IMAGES_DIR)
  const drafts = db.select({imagePath: schema.scanDrafts.imagePath}).from(schema.scanDrafts).all()

  const activePaths = new Set(drafts.map((d) => d.imagePath).filter(Boolean))

  let deleted = 0
  let kept = 0
  for (const file of files) {
    const relativePath = uploadUrl('scan-images', file)
    if (activePaths.has(relativePath)) {
      kept++
    } else {
      try {
        fs.unlinkSync(path.join(SCAN_IMAGES_DIR, file))
        deleted++
      } catch {
        /* ignore */
      }
    }
  }

  if (deleted > 0) console.log(`Cleaned up ${deleted} orphaned scan image(s)`)
  return {deleted, kept}
}

/** GET /api/devotions/scan-drafts: saved drafts, newest first, with how many devotions each holds. */
export function listScanDrafts() {
  return db
    .select({
      id: schema.scanDrafts.id,
      month: schema.scanDrafts.month,
      year: schema.scanDrafts.year,
      createdAt: schema.scanDrafts.createdAt,
      count: sql<number>`json_array_length(json_extract(${schema.scanDrafts.data}, '$.devotions'))`,
    })
    .from(schema.scanDrafts)
    .orderBy(desc(schema.scanDrafts.createdAt))
    .all()
}

/** GET /api/devotions/scan-drafts/:id */
export function getScanDraft(id: number) {
  const draft = db.select().from(schema.scanDrafts).where(eq(schema.scanDrafts.id, id)).get()
  if (!draft) throw new HttpError(404, 'Draft not found')
  return {...draft, data: JSON.parse(draft.data)}
}

/** A draft as the scan page saves it. `image` is a data URL or bare base64 JPEG, sent only when new. */
export interface ScanDraftBody {
  month?: unknown
  year?: unknown
  devotions?: unknown
  image?: unknown
}

// Save a sheet image under /uploads/scan-images and return its URL.
function saveScanImage(image: string): string {
  fs.mkdirSync(SCAN_IMAGES_DIR, {recursive: true})
  const filename = `scan-${Date.now()}.jpg`
  const fullPath = path.join(SCAN_IMAGES_DIR, filename)
  // Strip data URL prefix if present
  const base64 = image.includes(',') ? image.split(',')[1] : image
  fs.writeFileSync(fullPath, Buffer.from(base64, 'base64'))
  return uploadUrl('scan-images', filename)
}

function removeUpload(url: string) {
  try {
    fs.unlinkSync(urlToDiskPath(url))
  } catch {
    /* file may not exist */
  }
}

/** POST /api/devotions/scan-drafts */
export function createScanDraft(body: ScanDraftBody) {
  const {month, year, devotions, image} = body as {month: string; year: number; devotions: unknown; image?: string}
  const imagePath = image ? saveScanImage(image) : null

  return db
    .insert(schema.scanDrafts)
    .values({
      month,
      year,
      data: JSON.stringify({devotions}),
      imagePath,
    })
    .returning()
    .get()
}

/** PUT /api/devotions/scan-drafts/:id: a new image replaces (and deletes) the old one. */
export function updateScanDraft(id: number, body: ScanDraftBody): {id: number} {
  const {month, year, devotions, image} = body as {month: string; year: number; devotions: unknown; image?: string}

  let imagePath: string | undefined
  if (image) {
    const existing = db
      .select({imagePath: schema.scanDrafts.imagePath})
      .from(schema.scanDrafts)
      .where(eq(schema.scanDrafts.id, id))
      .get()
    if (existing?.imagePath) removeUpload(existing.imagePath)
    imagePath = saveScanImage(image)
  }

  const updates: Record<string, unknown> = {
    month,
    year,
    data: JSON.stringify({devotions}),
  }
  if (imagePath) updates.imagePath = imagePath

  db.update(schema.scanDrafts).set(updates).where(eq(schema.scanDrafts.id, id)).run()
  return {id}
}

/** DELETE /api/devotions/scan-drafts/:id, with its image. */
export function deleteScanDraft(id: number): {success: true} {
  const draft = db
    .select({imagePath: schema.scanDrafts.imagePath})
    .from(schema.scanDrafts)
    .where(eq(schema.scanDrafts.id, id))
    .get()
  if (draft?.imagePath) removeUpload(draft.imagePath)

  db.delete(schema.scanDrafts).where(eq(schema.scanDrafts.id, id)).run()
  return {success: true}
}

/**
 * POST /api/devotions/parse-image: read a handwritten sheet with Claude Vision and check its dates
 * and numbering. Any failure, a sandbox refusal included, answers 500 with its message and isn't
 * reported to Sentry, as the route always did.
 */
export async function parseScanImage(body: {image?: unknown; mediaType?: unknown}) {
  const {image, mediaType} = body as {image: string; mediaType: string}
  if (!image || !mediaType) throw new HttpError(400, 'image (base64) and mediaType are required')

  try {
    const result = await parseDevotionImage(image, mediaType)
    const issues = validateParsedDevotions(result.devotions, {month: result.month, year: result.year})
    return {...result, issues}
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('OCR error:', msg)
    throw new HttpError(500, msg)
  }
}

/** POST /api/devotions/validate-parsed: re-check dates and numbering after edits. */
export function validateParsedScan(body: {devotions?: unknown; month?: unknown; year?: unknown}) {
  const {devotions, month, year} = body as {
    devotions: ValidatableDevotion[]
    month?: string | null
    year?: number | null
  }
  if (!devotions || !Array.isArray(devotions)) throw new HttpError(400, 'devotions array is required')
  return {issues: validateParsedDevotions(devotions, {month, year})}
}

/** POST /api/devotions/check-existing: which of these devotion numbers already exist. */
export function checkExistingNumbers(numbers: unknown): {existing: number[]} {
  if (!numbers || !Array.isArray(numbers)) return {existing: []}

  const existing = db
    .select({number: schema.devotions.number})
    .from(schema.devotions)
    .where(
      sql`${schema.devotions.number} IN (${sql.join(
        (numbers as number[]).map((n) => sql`${n}`),
        sql`, `,
      )})`,
    )
    .all()
  return {existing: existing.map((e) => e.number)}
}

/** A reviewed row from the scan page, as POST /import-parsed takes it. */
export interface ParsedImportDevotion {
  date: string
  number: number
  devotionType: 'original' | 'favorite' | 'guest' | 'revisit'
  subcode?: string | null
  guestSpeaker?: string | null
  guestNumber?: number | null
  referencedDevotions?: number[]
  bibleReference?: string | null
  songName?: string | null
  generatedTitle?: string | null
  generatedBibleReference?: string | null
  generatedTalkingPoints?: string | null
  generatedPassageId?: number | null
  notes?: string | null
  flagged?: boolean
}

/**
 * POST /api/devotions/import-parsed: insert or update each reviewed devotion by number, then mark
 * the pool passages they used. A row that fails is listed in `errors`; the rest still import.
 */
function importParsedDevotionsUnrecorded(input: unknown) {
  if (!input || !Array.isArray(input)) throw new HttpError(400, 'devotions array is required')
  const devotions = input as ParsedImportDevotion[]

  // Scanned sheets rarely print guest numbers, so continue each speaker's
  // sequence. Walk in devotion order so rows in this batch chain off each other.
  for (const d of devotions.toSorted((a, b) => a.number - b.number)) {
    if (d.devotionType === 'guest' && d.guestSpeaker && d.guestNumber == null) {
      d.guestNumber = nextGuestNumber(d.guestSpeaker, d.number, devotions)
    }
  }

  let inserted = 0
  let updated = 0
  const errors: string[] = []
  const importedDevotions: Array<{number: number; id: number; passageId: number | null}> = []

  for (const d of devotions) {
    const refsJson = d.referencedDevotions?.length ? JSON.stringify(d.referencedDevotions) : null
    const hasGenerated = d.generatedTitle || d.generatedTalkingPoints
    const fields = {
      date: d.date,
      devotionType: d.devotionType,
      subcode: d.subcode || null,
      guestSpeaker: d.guestSpeaker || null,
      guestNumber: d.guestNumber ?? null,
      referencedDevotions: refsJson,
      bibleReference: d.bibleReference || d.generatedBibleReference || null,
      songName: d.devotionType === 'original' ? d.songName || null : null,
      notes: d.notes ?? null,
      flagged: d.flagged ?? false,
      ...(hasGenerated
        ? {
            title: d.generatedTitle || null,
            talkingPoints: d.generatedTalkingPoints || null,
          }
        : {}),
    }

    try {
      const existing = db
        .select({id: schema.devotions.id})
        .from(schema.devotions)
        .where(eq(schema.devotions.number, d.number))
        .get()

      if (existing) {
        db.update(schema.devotions)
          .set({...fields, updatedAt: sql`datetime('now')`})
          .where(eq(schema.devotions.id, existing.id))
          .run()
        updated++
        importedDevotions.push({number: d.number, id: existing.id, passageId: d.generatedPassageId ?? null})
      } else {
        const result = db
          .insert(schema.devotions)
          .values({...fields, number: d.number})
          .returning()
          .get()
        inserted++
        importedDevotions.push({number: d.number, id: result.id, passageId: d.generatedPassageId ?? null})
      }
    } catch (error: unknown) {
      errors.push(`#${d.number}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  // Mark pool passages as used
  for (const imp of importedDevotions) {
    if (imp.passageId) {
      db.update(schema.generatedPassages)
        .set({
          used: true,
          devotionId: imp.id,
          usedAt: sql`datetime('now')`,
        })
        .where(eq(schema.generatedPassages.id, imp.passageId))
        .run()
    }
  }

  return {inserted, updated, errors, total: devotions.length}
}

/** One scanned row for POST /enrich-parsed. */
export interface EnrichInput {
  number: number
  devotionType: string
  referencedDevotions: number[]
  bibleReference: string | null
}

/**
 * POST /api/devotions/enrich-parsed: for each scanned revisit, follow its first reference back
 * through earlier revisits to the original, and say whether its verse matches the original's.
 */
export function enrichParsedDevotions(input: unknown) {
  if (!input || !Array.isArray(input)) throw new HttpError(400, 'devotions array is required')
  const devotions = input as EnrichInput[]

  const results: Array<{
    number: number
    fullChain: number[]
    originalNumber: number | null
    originalReference: string | null
    verseMatch: boolean | null
  }> = []

  for (const d of devotions) {
    if (d.devotionType !== 'revisit' || !d.referencedDevotions?.length) {
      results.push({number: d.number, fullChain: [], originalNumber: null, originalReference: null, verseMatch: null})
      continue
    }

    // Backtrack the chain — always start from just the first reference
    let current = d.referencedDevotions[0]
    const chain: number[] = [current]
    const visited = new Set<number>([current])
    let originalRef: string | null = null
    let originalNum: number | null = null

    for (let depth = 0; depth < 20; depth++) {
      const devo = db.select().from(schema.devotions).where(eq(schema.devotions.number, current)).get()

      if (!devo) break

      if (devo.devotionType !== 'revisit' || !devo.referencedDevotions) {
        // Found the original
        originalNum = devo.number
        originalRef = devo.bibleReference
        break
      }

      // It's another revisit — follow the chain
      const refs: number[] = JSON.parse(devo.referencedDevotions)
      if (refs.length === 0) break

      const next = refs[0]
      if (visited.has(next)) break
      visited.add(next)
      chain.push(next)
      current = next
    }

    // Verify verse matches
    let verseMatch: boolean | null = null
    if (originalRef && d.bibleReference) {
      verseMatch = originalRef.trim().toLowerCase() === d.bibleReference.trim().toLowerCase()
    }

    results.push({
      number: d.number,
      fullChain: chain,
      originalNumber: originalNum,
      originalReference: originalRef,
      verseMatch,
    })
  }

  return results
}

/** POST /api/devotions/import-parsed, as one History Change. */
export function importParsedDevotions(input: unknown) {
  return recordDevotionChange(
    (_, t) => (t.length === 1 ? describeTouched(t) : `Imported a scanned schedule (${t.length} devotions)`),
    {ids: 'all'},
    () => importParsedDevotionsUnrecorded(input),
  )
}
