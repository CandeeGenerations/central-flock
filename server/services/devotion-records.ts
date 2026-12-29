import {and, asc, desc, eq, inArray, like, or, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {retargetDescriptionHeader} from '../lib/devotion-description-header.js'
import {HttpError} from '../lib/http-error.js'
import {fetchYoutubeTranscript} from '../lib/mac-bridge.js'
import {isUniqueConstraintError} from '../lib/route-helpers.js'
import {readWorkbookFromBuffer, sheetNames, sheetRows} from '../lib/xlsx-rows.js'
import {findBibleVerses} from './bible-verses.js'
import {annotateChainAuditStatus, computeRevisitsWithChainIssues} from './devotion-chain.js'
import {describeTouched, recordDevotionChange} from './devotion-history.js'
import {importDevotions, parseSheetRows} from './devotion-import.js'

// Devotions: the list, one devotion, create/update/delete, swaps, imports and the YouTube verse
// analysis. Served by the server functions in
// src/lib/server-fns/devotions.functions.ts. Each takes plain input and returns plain data, or
// throws an HttpError with the status and message the route answered with.

type DevotionRow = typeof schema.devotions.$inferSelect
type DevotionType = DevotionRow['devotionType']

/** Query-string values as Express hands them over; only strings are read. */
type QueryValue = unknown

/**
 * A guest's number counts their appearances, so it's one past the highest number that speaker holds
 * on any earlier devotion. `extra` lets a batch see rows it hasn't written yet.
 */
export function nextGuestNumber(
  speaker: string,
  devotionNumber: number,
  extra: Array<{number: number; guestSpeaker?: string | null; guestNumber?: number | null}> = [],
): number {
  const row = db
    .select({max: sql<number | null>`max(${schema.devotions.guestNumber})`})
    .from(schema.devotions)
    .where(and(eq(schema.devotions.guestSpeaker, speaker), sql`${schema.devotions.number} < ${devotionNumber}`))
    .get()
  let max = row?.max ?? 0
  for (const d of extra) {
    if (d.guestSpeaker === speaker && d.number < devotionNumber && d.guestNumber != null) {
      max = Math.max(max, d.guestNumber)
    }
  }
  return max + 1
}

export interface DevotionListQuery {
  search?: QueryValue
  dateFrom?: QueryValue
  dateTo?: QueryValue
  months?: QueryValue
  devotionType?: QueryValue
  guestSpeaker?: QueryValue
  status?: QueryValue
  pipelineMissing?: QueryValue
  flagged?: QueryValue
  chainIssues?: QueryValue
  page?: QueryValue
  limit?: QueryValue
  sort?: QueryValue
  sortDir?: QueryValue
}

const PIPELINE_STEPS = ['produced', 'rendered', 'youtube', 'facebookInstagram', 'podcast'] as const

/** GET /api/devotions: one page of the list with filters and sorting. */
export async function listDevotions(query: DevotionListQuery) {
  const {
    search,
    dateFrom,
    dateTo,
    months,
    devotionType,
    guestSpeaker,
    status,
    pipelineMissing,
    flagged,
    chainIssues,
    page = '1',
    limit = '50',
    sort = 'date',
    sortDir = 'desc',
  } = query
  const offset = (Number(page) - 1) * Number(limit)
  const conditions = []

  if (search && typeof search === 'string') {
    const searchNum = search.replace(/^#/, '')
    const isNumber = /^\d+$/.test(searchNum)
    conditions.push(
      or(
        like(schema.devotions.songName, `%${search}%`),
        like(schema.devotions.bibleReference, `%${search}%`),
        like(schema.devotions.notes, `%${search}%`),
        like(schema.devotions.title, `%${search}%`),
        ...(isNumber ? [eq(schema.devotions.number, Number(searchNum))] : []),
      ),
    )
  }

  if (dateFrom && typeof dateFrom === 'string') {
    conditions.push(sql`${schema.devotions.date} >= ${dateFrom}`)
  }
  if (dateTo && typeof dateTo === 'string') {
    conditions.push(sql`${schema.devotions.date} <= ${dateTo}`)
  }
  if (months && typeof months === 'string') {
    const monthList = months
      .split(',')
      .map((m) => m.trim())
      .filter((m) => /^\d{4}-\d{2}$/.test(m))
    if (monthList.length > 0) {
      const monthConditions = monthList.map((ym) => {
        const [y, m] = ym.split('-').map(Number)
        const lastDay = new Date(y, m, 0).getDate()
        const from = `${ym}-01`
        const to = `${ym}-${String(lastDay).padStart(2, '0')}`
        return and(sql`${schema.devotions.date} >= ${from}`, sql`${schema.devotions.date} <= ${to}`)
      })
      const monthOr = monthConditions.length === 1 ? monthConditions[0] : or(...monthConditions)
      if (monthOr) conditions.push(monthOr)
    }
  }
  if (devotionType && typeof devotionType === 'string') {
    const types = devotionType
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean) as DevotionType[]
    if (types.length === 1) {
      conditions.push(eq(schema.devotions.devotionType, types[0]))
    } else if (types.length > 1) {
      conditions.push(inArray(schema.devotions.devotionType, types))
    }
  }
  if (guestSpeaker && typeof guestSpeaker === 'string') {
    const speakers = guestSpeaker
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (speakers.length === 1) {
      conditions.push(eq(schema.devotions.guestSpeaker, speakers[0]))
    } else if (speakers.length > 1) {
      conditions.push(inArray(schema.devotions.guestSpeaker, speakers))
    }
  }
  if (status && typeof status === 'string') {
    if (status === 'complete') {
      conditions.push(
        and(
          eq(schema.devotions.produced, true),
          eq(schema.devotions.rendered, true),
          eq(schema.devotions.youtube, true),
          eq(schema.devotions.facebookInstagram, true),
          eq(schema.devotions.podcast, true),
        ),
      )
    } else if (status === 'incomplete') {
      conditions.push(
        or(
          eq(schema.devotions.produced, false),
          eq(schema.devotions.rendered, false),
          eq(schema.devotions.youtube, false),
          eq(schema.devotions.facebookInstagram, false),
          eq(schema.devotions.podcast, false),
        ),
      )
    }
  }

  if (pipelineMissing && typeof pipelineMissing === 'string') {
    const steps = pipelineMissing
      .split(',')
      .map((s) => s.trim())
      .filter((s): s is (typeof PIPELINE_STEPS)[number] => (PIPELINE_STEPS as readonly string[]).includes(s))
    for (const s of steps) conditions.push(eq(schema.devotions[s], false))
  }

  if (flagged === 'true') {
    conditions.push(eq(schema.devotions.flagged, true))
  }

  if (chainIssues === 'true') {
    const issueIds = computeRevisitsWithChainIssues()
    conditions.push(issueIds.length > 0 ? inArray(schema.devotions.id, issueIds) : sql`1 = 0`)
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined

  const getOrderBy = () => {
    const dir = sortDir === 'asc' ? asc : desc
    switch (sort) {
      case 'number':
        return [dir(schema.devotions.number)]
      case 'date':
        return [dir(schema.devotions.date)]
      case 'devotionType':
        return [dir(schema.devotions.devotionType)]
      default:
        return [dir(schema.devotions.date)]
    }
  }

  const [data, countResult] = await Promise.all([
    db
      .select()
      .from(schema.devotions)
      .where(where)
      .limit(Number(limit))
      .offset(offset)
      .orderBy(...getOrderBy()),
    db
      .select({count: sql<number>`count(*)`})
      .from(schema.devotions)
      .where(where),
  ])

  // Each revisit in the page gets chainAuditStatus: 'ok' | 'issues' | null.
  return {
    data: annotateChainAuditStatus(data),
    total: countResult[0].count,
    page: Number(page),
    limit: Number(limit),
  }
}

/** GET /api/devotions/:id, with the id of the pool passage assigned to it. */
export function getDevotion(id: number) {
  const devotion = db.select().from(schema.devotions).where(eq(schema.devotions.id, id)).get()
  if (!devotion) throw new HttpError(404, 'Devotion not found')

  const linkedPassage = db
    .select({id: schema.generatedPassages.id})
    .from(schema.generatedPassages)
    .where(eq(schema.generatedPassages.devotionId, devotion.id))
    .get()

  return {...devotion, linkedPassageId: linkedPassage?.id ?? null}
}

/** GET /api/devotions/by-numbers?numbers=1,2,3 */
export function getDevotionsByNumbers(numbers: QueryValue) {
  if (!numbers || typeof numbers !== 'string') return []
  const nums = numbers
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0)
  if (nums.length === 0) return []
  return db.select().from(schema.devotions).where(inArray(schema.devotions.number, nums)).all()
}

/** GET /api/devotions/tyler-previous: past Tyler devotions, newest first, for reusing on a scan. */
export function getTylerPrevious() {
  return db
    .select({
      id: schema.devotions.id,
      number: schema.devotions.number,
      date: schema.devotions.date,
      subcode: schema.devotions.subcode,
      bibleReference: schema.devotions.bibleReference,
      title: schema.devotions.title,
      talkingPoints: schema.devotions.talkingPoints,
    })
    .from(schema.devotions)
    .where(and(eq(schema.devotions.devotionType, 'guest'), eq(schema.devotions.guestSpeaker, 'Tyler')))
    .orderBy(desc(schema.devotions.date))
    .all()
}

/** GET /api/devotions/months: distinct months with data, newest first. */
export function getDevotionMonths(): string[] {
  const months = db
    .select({month: sql<string>`substr(${schema.devotions.date}, 1, 7)`})
    .from(schema.devotions)
    .groupBy(sql`substr(${schema.devotions.date}, 1, 7)`)
    .orderBy(desc(sql`substr(${schema.devotions.date}, 1, 7)`))
    .all()
  return months.map((m) => m.month)
}

/** GET /api/devotions/next-number */
export function getNextDevotionNumber(): {next: number} {
  const result = db
    .select({max: sql<number>`max(${schema.devotions.number})`})
    .from(schema.devotions)
    .get()
  return {next: (result?.max || 0) + 1}
}

/** The body of POST /api/devotions and PUT /api/devotions/:id, as the client sends it. */
export type DevotionBody = Record<string, any>

/** POST /api/devotions. A taken number is a 409. */
function createDevotionUnrecorded(body: DevotionBody): DevotionRow {
  try {
    return db
      .insert(schema.devotions)
      .values({
        date: body.date,
        number: body.number,
        devotionType: body.devotionType,
        subcode: body.subcode || null,
        guestSpeaker: body.guestSpeaker || null,
        guestNumber:
          body.guestNumber ??
          (body.devotionType === 'guest' && body.guestSpeaker ? nextGuestNumber(body.guestSpeaker, body.number) : null),
        referencedDevotions: body.referencedDevotions || null,
        bibleReference: body.bibleReference || null,
        songName: body.songName || null,
        title: body.title || null,
        talkingPoints: body.talkingPoints || null,
        youtubeDescription: body.youtubeDescription || null,
        facebookDescription: body.facebookDescription || null,
        podcastDescription: body.podcastDescription || null,
        produced: body.produced ?? false,
        rendered: body.rendered ?? false,
        youtube: body.youtube ?? false,
        facebookInstagram: body.facebookInstagram ?? false,
        podcast: body.podcast ?? false,
        notes: body.notes || null,
        flagged: body.flagged ?? false,
      })
      .returning()
      .get()
  } catch (error: unknown) {
    if (isUniqueConstraintError(error)) throw new HttpError(409, 'A devotion with this number already exists')
    throw error
  }
}

/** PUT /api/devotions/:id: only the fields present in the body change. */
function updateDevotionUnrecorded(id: number, body: DevotionBody): DevotionRow {
  const result = db
    .update(schema.devotions)
    .set({
      date: body.date ?? undefined,
      number: body.number ?? undefined,
      devotionType: body.devotionType ?? undefined,
      subcode: body.subcode !== undefined ? body.subcode || null : undefined,
      guestSpeaker: body.guestSpeaker !== undefined ? body.guestSpeaker || null : undefined,
      guestNumber: body.guestNumber !== undefined ? (body.guestNumber ?? null) : undefined,
      referencedDevotions: body.referencedDevotions !== undefined ? body.referencedDevotions || null : undefined,
      bibleReference: body.bibleReference !== undefined ? body.bibleReference || null : undefined,
      songName: body.songName !== undefined ? body.songName || null : undefined,
      title: body.title !== undefined ? body.title || null : undefined,
      talkingPoints: body.talkingPoints !== undefined ? body.talkingPoints || null : undefined,
      youtubeDescription: body.youtubeDescription !== undefined ? body.youtubeDescription || null : undefined,
      facebookDescription: body.facebookDescription !== undefined ? body.facebookDescription || null : undefined,
      podcastDescription: body.podcastDescription !== undefined ? body.podcastDescription || null : undefined,
      produced: body.produced ?? undefined,
      rendered: body.rendered ?? undefined,
      youtube: body.youtube ?? undefined,
      facebookInstagram: body.facebookInstagram ?? undefined,
      podcast: body.podcast ?? undefined,
      notes: body.notes !== undefined ? body.notes || null : undefined,
      flagged: body.flagged ?? undefined,
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.devotions.id, id))
    .returning()
    .get()

  if (!result) throw new HttpError(404, 'Devotion not found')
  return result
}

/** DELETE /api/devotions/:id */
function deleteDevotionUnrecorded(id: number): {success: true} {
  const result = db.delete(schema.devotions).where(eq(schema.devotions.id, id)).returning().get()
  if (!result) throw new HttpError(404, 'Devotion not found')
  return {success: true}
}

export const TOGGLE_FIELDS = ['produced', 'rendered', 'youtube', 'facebookInstagram', 'podcast', 'flagged'] as const
type ToggleField = (typeof TOGGLE_FIELDS)[number]

/** PATCH /api/devotions/:id/toggle/:field: flip one of the pipeline checkboxes or the flag. */
function toggleDevotionFieldUnrecorded(id: number, fieldName: string): DevotionRow {
  const field = fieldName as ToggleField
  if (!TOGGLE_FIELDS.includes(field)) {
    throw new HttpError(400, `Invalid field: ${field}. Must be one of: ${TOGGLE_FIELDS.join(', ')}`)
  }

  const devotion = db.select().from(schema.devotions).where(eq(schema.devotions.id, id)).get()
  if (!devotion) throw new HttpError(404, 'Devotion not found')

  return db
    .update(schema.devotions)
    .set({
      [field]: !devotion[field],
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.devotions.id, id))
    .returning()
    .get()
}

// Content columns swapped between two devotions (box model: number+date+id+createdAt stay).
// See docs/adr/0016-devotion-swap-box-model.md.
const SWAP_FIELDS = [
  'devotionType',
  'subcode',
  'guestSpeaker',
  'guestNumber',
  'referencedDevotions',
  'bibleReference',
  'songName',
  'title',
  'talkingPoints',
  'youtubeDescription',
  'facebookDescription',
  'podcastDescription',
  'produced',
  'rendered',
  'youtube',
  'facebookInstagram',
  'podcast',
  'notes',
  'flagged',
  'chainIgnores',
] as const

function parseNumberList(raw: string | null): number[] {
  if (!raw) return []
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((n) => typeof n === 'number') : []
  } catch {
    return []
  }
}

/**
 * GET /api/devotions/:id/swap-check?targetId=: warn if either number is cited in other devotions'
 * chains (referencedDevotions/chainIgnores). The box model leaves those refs alone.
 */
export function checkDevotionSwap(
  id: number,
  targetId: number,
): {referencedNumbers: number[]; citations: Record<string, number[]>} {
  if (!Number.isInteger(id) || !Number.isInteger(targetId)) throw new HttpError(400, 'id and targetId required')
  const both = db
    .select({id: schema.devotions.id, number: schema.devotions.number})
    .from(schema.devotions)
    .where(inArray(schema.devotions.id, [id, targetId]))
    .all()
  const numbers = both.map((d) => d.number)
  const others = db
    .select({
      number: schema.devotions.number,
      referencedDevotions: schema.devotions.referencedDevotions,
      chainIgnores: schema.devotions.chainIgnores,
    })
    .from(schema.devotions)
    .all()
  const citedBy = new Map<number, number[]>() // swapped number -> citing devotion numbers
  for (const o of others) {
    if (numbers.includes(o.number)) continue // ignore the two being swapped
    const refs = new Set([...parseNumberList(o.referencedDevotions), ...parseNumberList(o.chainIgnores)])
    for (const n of numbers) if (refs.has(n)) citedBy.set(n, [...(citedBy.get(n) ?? []), o.number])
  }
  return {
    referencedNumbers: [...citedBy.keys()],
    citations: Object.fromEntries([...citedBy.entries()].map(([n, by]) => [n, by])),
  }
}

/** POST /api/devotions/:id/swap {targetId}: swap content and passage links between two devotions. */
function swapDevotionsUnrecorded(id: number, targetId: number): {a: DevotionRow; b: DevotionRow} {
  if (!Number.isInteger(id) || !Number.isInteger(targetId)) throw new HttpError(400, 'id and targetId required')
  if (id === targetId) throw new HttpError(400, 'cannot swap a devotion with itself')
  const a = db.select().from(schema.devotions).where(eq(schema.devotions.id, id)).get()
  const b = db.select().from(schema.devotions).where(eq(schema.devotions.id, targetId)).get()
  if (!a || !b) throw new HttpError(404, 'devotion not found')

  // Descriptions are hand-authored (Timestamps blocks etc.) but open with a
  // header naming the slot: "#2345 - August 27, 2026". That header describes
  // the box, not the content, so it must stay behind when the text moves —
  // otherwise the arriving devotion publishes under the number it came from.
  // Only the header line is rewritten; everything typed is preserved.
  const pick = (row: DevotionRow, dest: DevotionRow) => ({
    ...Object.fromEntries(SWAP_FIELDS.map((f) => [f, row[f]])),
    youtubeDescription: retargetDescriptionHeader(row.youtubeDescription, dest.number, dest.date),
    facebookDescription: retargetDescriptionHeader(row.facebookDescription, dest.number, dest.date),
    podcastDescription: retargetDescriptionHeader(row.podcastDescription, dest.number, dest.date),
  })

  db.transaction((tx) => {
    // A receives B's content and vice versa.
    tx.update(schema.devotions)
      .set({...pick(b, a), updatedAt: sql`datetime('now')`})
      .where(eq(schema.devotions.id, id))
      .run()
    tx.update(schema.devotions)
      .set({...pick(a, b), updatedAt: sql`datetime('now')`})
      .where(eq(schema.devotions.id, targetId))
      .run()
    // Passages follow content: swap devotionId links A <-> B in one atomic statement.
    tx.run(
      sql`UPDATE generated_passages SET devotion_id = CASE devotion_id WHEN ${id} THEN ${targetId} WHEN ${targetId} THEN ${id} END WHERE devotion_id IN (${id}, ${targetId})`,
    )
  })

  const updatedA = db.select().from(schema.devotions).where(eq(schema.devotions.id, id)).get()
  const updatedB = db.select().from(schema.devotions).where(eq(schema.devotions.id, targetId)).get()
  return {a: updatedA!, b: updatedB!}
}

/**
 * Write a Tyler devotion's YouTube description with its timestamps. POST /api/devotions/timestamps
 * (src/routes/api/devotions.timestamps.ts), which the devotion script on the Mac calls with X-API-Key.
 */
function addDevotionTimestampsUnrecorded(body: {number?: unknown; timestamp?: unknown}): DevotionRow {
  const {number, timestamp} = body
  if (!number || !timestamp) throw new HttpError(400, 'number and timestamp are required')

  const devotion = db
    .select()
    .from(schema.devotions)
    .where(eq(schema.devotions.number, Number(number)))
    .get()
  if (!devotion) throw new HttpError(404, `Devotion #${number} not found`)

  const isTyler = devotion.devotionType === 'guest' && devotion.guestSpeaker === 'Tyler'
  if (!isTyler) throw new HttpError(400, `Devotion #${number} is not a Tyler devotion`)

  const [y, m, d] = devotion.date.split('-').map(Number)
  const formattedDate = new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
  const year = devotion.date.split('-')[0]

  const youtubeDescription = [
    'From the Shepherd to the Sheep',
    `#${String(devotion.number).padStart(3, '0')} - ${formattedDate}`,
    `Timestamps:\n0:00 Intro by Pastor Weniger\n0:59 Devotional by Pastor Candee\n${(timestamp as string).trim()} Conclusion by Pastor Weniger`,
    "Join Pastor Candee for this morning's devotional!",
    '#cbc #cbcwoodbridge #dailydevotional',
    'CBC - Central Baptist Church (Woodbridge, VA)',
    `Copyright © ${year}`,
  ].join('\n\n')

  return db
    .update(schema.devotions)
    .set({youtubeDescription, updatedAt: sql`datetime('now')`})
    .where(eq(schema.devotions.id, devotion.id))
    .returning()
    .get()
}

/**
 * POST /api/devotions/bible-verses: find the Bible references in a YouTube video's transcript. The
 * transcript is a public read-only fetch (allowed in a sandbox); the analysis is a Claude call.
 */
export async function analyzeBibleVerses(
  url: unknown,
): Promise<{result: string; videoId: string; transcriptSegments: number}> {
  if (!url || typeof url !== 'string' || !url.trim()) throw new HttpError(400, 'url is required')

  let videoId = url.trim()
  const m = videoId.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\s]+)/)
  if (m) videoId = m[1]

  let transcript
  try {
    transcript = await fetchYoutubeTranscript(videoId)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    throw new HttpError(422, `Failed to fetch transcript. Make sure the video has captions. ${msg}`)
  }

  if (!transcript || transcript.length === 0) throw new HttpError(404, 'No transcript found for this video')

  const transcriptText = transcript
    .map((entry) => {
      const minutes = Math.floor(entry.offset / 60000)
      const seconds = Math.floor((entry.offset % 60000) / 1000)
      const timestamp = `${minutes}:${String(seconds).padStart(2, '0')}`
      return `[${timestamp}] ${entry.text}`
    })
    .join('\n')

  const result = await findBibleVerses(transcriptText)

  return {result, videoId, transcriptSegments: transcript.length}
}

const MONTH_NUMBERS: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
}

/** POST /api/devotions/import: import a year's Devotional Log workbook (base64 xlsx), one sheet per month. */
export async function importDevotionsWorkbook(body: {data?: unknown; filename?: unknown; year?: unknown}) {
  const {data, filename, year: yearOverride} = body as {data: string; filename: string; year?: number}
  if (!data) throw new HttpError(400, 'base64-encoded xlsx data is required')

  const buffer = Buffer.from(data, 'base64')
  const workbook = await readWorkbookFromBuffer(buffer)

  // Extract year from filename like "Devotional Log (2026).xlsx"
  const yearMatch = filename?.match(/\((\d{4})\)/)
  const fileYear = yearMatch ? parseInt(yearMatch[1]) : yearOverride || new Date().getFullYear()

  const allDevotions: ReturnType<typeof parseSheetRows>['devotions'] = []
  const allWarnings: string[] = []

  for (const sheetName of sheetNames(workbook)) {
    const month = MONTH_NUMBERS[sheetName.toLowerCase()]
    if (!month) {
      allWarnings.push(`Skipping unknown sheet: ${sheetName}`)
      continue
    }

    const sheet = workbook.getWorksheet(sheetName)
    if (!sheet) continue
    const rows = sheetRows(sheet)

    const {devotions, warnings} = parseSheetRows(rows, fileYear, month)
    allDevotions.push(...devotions)
    allWarnings.push(...warnings.map((w) => `[${sheetName}] ${w}`))
  }

  const result = importDevotions(allDevotions)

  return {
    ...result,
    total: allDevotions.length,
    warnings: allWarnings,
  }
}

export interface GuideEntry {
  number: number
  title?: string
  youtubeDescription?: string
  facebookDescription?: string
  podcastDescription?: string
}

/** POST /api/devotions/import-guide: titles and descriptions from the publishing guide JSON. */
function importPublishingGuideUnrecorded(entries: unknown): {updated: number; notFound: number; total: number} {
  if (!entries || !Array.isArray(entries)) throw new HttpError(400, 'entries array is required')

  let updated = 0
  let notFound = 0

  for (const entry of entries as GuideEntry[]) {
    const result = db
      .update(schema.devotions)
      .set({
        title: entry.title || undefined,
        youtubeDescription: entry.youtubeDescription || undefined,
        facebookDescription: entry.facebookDescription || undefined,
        podcastDescription: entry.podcastDescription || undefined,
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(schema.devotions.number, entry.number))
      .returning()
      .get()

    if (result) updated++
    else notFound++
  }

  return {updated, notFound, total: entries.length}
}

/** POST /api/devotions, as one History Change. */
export function createDevotion(body: DevotionBody): DevotionRow {
  return recordDevotionChange(
    (_, t) => describeTouched(t),
    {created: (r) => [r.id]},
    () => createDevotionUnrecorded(body),
  )
}

/** PUT /api/devotions/:id, as one History Change. */
export function updateDevotion(id: number, body: DevotionBody): DevotionRow {
  return recordDevotionChange(
    (_, t) => describeTouched(t),
    {ids: [id]},
    () => updateDevotionUnrecorded(id, body),
  )
}

/** DELETE /api/devotions/:id, as one History Change. */
export function deleteDevotion(id: number): {success: true} {
  return recordDevotionChange(
    (_, t) => describeTouched(t),
    {ids: [id]},
    () => deleteDevotionUnrecorded(id),
  )
}

/** PATCH /api/devotions/:id/toggle/:field, as one History Change. */
export function toggleDevotionField(id: number, fieldName: string): DevotionRow {
  return recordDevotionChange(
    (_, t) => describeTouched(t),
    {ids: [id]},
    () => toggleDevotionFieldUnrecorded(id, fieldName),
  )
}

/** Swap two devotions' content, as one History Change. */
export function swapDevotions(id: number, targetId: number): {a: DevotionRow; b: DevotionRow} {
  return recordDevotionChange(
    (r) => `Swapped #${r.a.number} and #${r.b.number}`,
    {ids: [id, targetId]},
    () => swapDevotionsUnrecorded(id, targetId),
  )
}

/** POST /api/devotions/timestamps, as one History Change. */
export function addDevotionTimestamps(body: {number?: unknown; timestamp?: unknown}): DevotionRow {
  const found = db
    .select({id: schema.devotions.id})
    .from(schema.devotions)
    .where(eq(schema.devotions.number, Number(body.number)))
    .get()
  return recordDevotionChange(
    (r) => `Added timestamps to #${r.number}`,
    {ids: found ? [found.id] : []},
    () => addDevotionTimestampsUnrecorded(body),
  )
}

/** POST /api/devotions/import-guide, as one History Change. */
export function importPublishingGuide(entries: unknown): {updated: number; notFound: number; total: number} {
  return recordDevotionChange(
    (_, t) => (t.length === 1 ? describeTouched(t) : `Imported the publishing guide (${t.length} devotions)`),
    {ids: 'all'},
    () => importPublishingGuideUnrecorded(entries),
  )
}
