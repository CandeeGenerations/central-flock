import {and, asc, desc, eq, like, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {getSetting} from '../routes/settings.js'
import {buildCorrectionNote} from './gwendolyn-correction-note.js'
import {generateHashtags} from './gwendolyn-hashtags.js'
import {parseDevotional} from './gwendolyn-parse.js'
import {
  type BlockCheck,
  type Dismissal,
  checkBlock,
  explainNotFound,
  openFindingCount,
  pruneDismissals,
} from './scripture-check.js'

// Gwendolyn's devotionals: the list, one devotional with its Scripture Check, parsing pasted text,
// CRUD, hashtags (a Claude call) and scheduling the text that sends her the video. Served by
// /api/gwendolyn-devotions (Express, the legacy entry) and by the server functions in
// src/lib/server-fns/gwendolyn-devotions.functions.ts. Nothing here leaves the app except the
// Claude calls, which go through createMessage and refuse in a sandbox.

const table = schema.gwendolynDevotions

type StoredBlock =
  {type: 'point'; text: string} | {type: 'scripture'; text: string; reference: string; dismissals?: Dismissal[]}

// A scripture block's lead-in is the point just before it
function leadInOf(blocks: StoredBlock[], i: number): string | undefined {
  const prev = blocks[i - 1]
  return prev?.type === 'point' ? prev.text : undefined
}

// Index-aligned with the blocks; null for points, which the Scripture Check never looks at
function checksFor(blocks: StoredBlock[]): (BlockCheck | null)[] {
  return blocks.map((b, i) => (b.type === 'scripture' ? checkBlock({...b, leadIn: leadInOf(blocks, i)}) : null))
}

function countOpenFindings(blocks: StoredBlock[]): number {
  return checksFor(blocks).reduce((n, c) => n + (c ? openFindingCount(c) : 0), 0)
}

// Drops Dismissals that no longer match a Finding, so edits don't leave stale ones behind
function withPrunedDismissals(blocks: StoredBlock[]): StoredBlock[] {
  return blocks.map((b, i) => {
    if (b.type !== 'scripture') return b
    const kept = pruneDismissals({...b, leadIn: leadInOf(blocks, i)})
    return {type: 'scripture', text: b.text, reference: b.reference, ...(kept ? {dismissals: kept} : {})}
  })
}

function nowUtc(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}

function withBlocks<T extends {blocks: string}>(row: T) {
  return {...row, blocks: JSON.parse(row.blocks) as StoredBlock[]}
}

function getRowOr404(id: number) {
  const row = db.select().from(table).where(eq(table.id, id)).get()
  if (!row) throw new HttpError(404, 'Not found')
  return row
}

/** Query-string values as Express hands them over. */
export interface GwendolynListQuery {
  search?: unknown
  status?: unknown
  page?: unknown
  limit?: unknown
  sort?: unknown
  sortDir?: unknown
}

/** GET /api/gwendolyn-devotions: one page (or `limit=all`), each row with its open Finding count. */
export async function listGwendolynDevotionals(query: GwendolynListQuery) {
  const search = query.search as string | undefined
  const status = query.status as string | undefined
  const page = Math.max(1, parseInt(query.page as string) || 1)
  // limit=all returns every row on one page
  const all = query.limit === 'all'
  const limit = all ? -1 : Math.min(100, Math.max(1, parseInt(query.limit as string) || 25))
  const sort = (query.sort as string) || 'date'
  const sortDir = (query.sortDir as string) === 'asc' ? 'asc' : 'desc'
  const offset = all ? 0 : (page - 1) * limit

  const conditions = []
  if (search) conditions.push(like(table.title, `%${search}%`))
  if (status && status !== 'all') conditions.push(eq(table.status, status as never))

  const where = conditions.length > 0 ? and(...conditions) : undefined

  const orderCol = sort === 'title' ? table.title : sort === 'createdAt' ? table.createdAt : table.date
  const orderFn = sortDir === 'asc' ? asc : desc

  const [data, totalRow] = await Promise.all([
    db.select().from(table).where(where).orderBy(orderFn(orderCol)).limit(limit).offset(offset).all(),
    db
      .select({count: sql<number>`count(*)`})
      .from(table)
      .where(where)
      .get(),
  ])

  const total = totalRow?.count ?? 0

  const parsed = data.map((row) => {
    const blocks = JSON.parse(row.blocks) as StoredBlock[]
    return {...row, blocks, openFindings: countOpenFindings(blocks)}
  })

  return {data: parsed, total, page, limit}
}

/** GET /api/gwendolyn-devotions/:id, with the Scripture Check and the correction note. */
export function getGwendolynDevotional(id: number) {
  const row = getRowOr404(id)
  const blocks = JSON.parse(row.blocks) as StoredBlock[]
  const checks = checksFor(blocks)
  return {
    ...row,
    blocks,
    checks,
    correctionNote: buildCorrectionNote({rawInput: row.rawInput, blocks, checks}),
  }
}

/**
 * POST /api/gwendolyn-devotions/parse: split pasted text into blocks, with hashtags and the Scripture
 * Check; nothing is saved. A failed hashtag call comes back as `warning`, not an error.
 */
export async function parseGwendolynText(rawText: unknown) {
  if (!(rawText as string | undefined)?.trim()) throw new HttpError(400, 'rawText is required')

  const parsed = parseDevotional(rawText as string)

  const deriveText = parsed.blocks
    .map((b) => (b.type === 'scripture' ? `"${b.text}" ${b.reference}`.trim() : b.text))
    .join('\n\n')

  let hashtags = ''
  let warning: string | undefined

  // The AI fallback only runs for blocks the Bible Text lookup couldn't place
  const [, checks] = await Promise.all([
    generateHashtags(deriveText).then(
      (h) => void (hashtags = h),
      (err) => void (warning = err instanceof Error ? err.message : 'Hashtag generation failed'),
    ),
    Promise.all(
      parsed.blocks.map((b, i) =>
        b.type === 'scripture' ? explainNotFound({...b, leadIn: leadInOf(parsed.blocks, i)}) : null,
      ),
    ),
  ])

  return {
    title: parsed.title,
    date: parsed.date,
    blocks: parsed.blocks,
    checks,
    hashtags,
    rawInput: parsed.rawInput,
    ...(warning ? {warning} : {}),
  }
}

/**
 * POST /api/gwendolyn-devotions/check: the Scripture Check without saving. Deterministic (the live
 * re-check) unless `ai` is set, which runs the AI fallback on the blocks' Not Found Findings. Each
 * block carries its own `leadIn`; the client sends only the blocks it needs checked.
 */
export async function checkGwendolynBlocks(body: {blocks?: unknown; ai?: unknown}) {
  const {blocks, ai} = body as {blocks?: (StoredBlock & {leadIn?: string})[]; ai?: boolean}
  if (!Array.isArray(blocks)) throw new HttpError(400, 'blocks is required')
  const checks = ai
    ? await Promise.all(blocks.map((b) => (b?.type === 'scripture' ? explainNotFound(b) : null)))
    : blocks.map((b) => (b?.type === 'scripture' ? checkBlock(b) : null))
  return {checks}
}

/** POST /api/gwendolyn-devotions */
export function createGwendolynDevotional(body: {
  title?: unknown
  date?: unknown
  blocks?: unknown
  hashtags?: unknown
  rawInput?: unknown
  status?: unknown
}) {
  const {title, date, blocks, hashtags, rawInput, status} = body as {
    title: string
    date: string
    blocks: unknown[]
    hashtags?: string
    rawInput?: string
    status?: string
  }

  if (!title || !date || !blocks?.length) throw new HttpError(400, 'title, date, and blocks are required')

  const row = db
    .insert(table)
    .values({
      title,
      date,
      blocks: JSON.stringify(withPrunedDismissals(blocks as StoredBlock[])),
      hashtags: hashtags ?? '',
      rawInput: rawInput ?? null,
      status: (status as never) ?? 'received',
    })
    .returning()
    .get()

  return withBlocks(row)
}

/** PUT /api/gwendolyn-devotions/:id. No rawInput: the Original is set once, on create, and never altered. */
export function updateGwendolynDevotional(
  id: number,
  body: {title?: unknown; date?: unknown; blocks?: unknown; hashtags?: unknown; status?: unknown},
) {
  getRowOr404(id)

  const {title, date, blocks, hashtags, status} = body as {
    title?: string
    date?: string
    blocks?: StoredBlock[]
    hashtags?: string
    status?: string
  }

  const updated = db
    .update(table)
    .set({
      ...(title !== undefined ? {title} : {}),
      ...(date !== undefined ? {date} : {}),
      ...(blocks !== undefined ? {blocks: JSON.stringify(withPrunedDismissals(blocks))} : {}),
      ...(hashtags !== undefined ? {hashtags} : {}),
      ...(status !== undefined ? {status: status as never} : {}),
      updatedAt: nowUtc(),
    })
    .where(eq(table.id, id))
    .returning()
    .get()

  return withBlocks(updated)
}

/** PATCH /api/gwendolyn-devotions/:id/status */
export function updateGwendolynStatus(id: number, status: unknown) {
  if (!status) throw new HttpError(400, 'status is required')
  getRowOr404(id)

  const updated = db
    .update(table)
    .set({status: status as never, updatedAt: nowUtc()})
    .where(eq(table.id, id))
    .returning()
    .get()

  return withBlocks(updated)
}

/** POST /api/gwendolyn-devotions/:id/regenerate-hashtags (a Claude call). */
export async function regenerateGwendolynHashtags(id: number): Promise<{hashtags: string}> {
  const existing = getRowOr404(id)

  const blocks = JSON.parse(existing.blocks) as Array<{type: string; text: string; reference?: string}>
  const deriveText = blocks
    .map((b) => (b.type === 'scripture' ? `"${b.text}" ${b.reference ?? ''}`.trim() : b.text))
    .join('\n\n')

  const hashtags = await generateHashtags(deriveText)

  db.update(table).set({hashtags, updatedAt: nowUtc()}).where(eq(table.id, id)).run()

  return {hashtags}
}

/** The devotion reel's public URL for a date (YYYY-MM-DD). */
export function buildDevoVideoUrl(date: string): string {
  // date = YYYY-MM-DD → https://cbcwoodbridge-social.s3.us-east-1.amazonaws.com/YYYY/MM/devo-reels-YYYYMMDD.mp4
  const [y, m, d] = date.split('-')
  return `https://cbcwoodbridge-social.s3.us-east-1.amazonaws.com/${y}/${m}/devo-reels-${y}${m}${d}.mp4`
}

/**
 * POST /api/gwendolyn-devotions/:id/schedule-message: schedule a text to the configured Gwendolyn
 * person with the reel's URL (or `content`). The scheduler sends it later through the Mac bridge.
 */
export function scheduleGwendolynMessage(
  id: number,
  body: {scheduledAt?: unknown; content?: unknown},
): {messageId: number; url: string; scheduledAt: string} {
  const devotional = getRowOr404(id)

  const personIdStr = getSetting('gwendolynPersonId').trim()
  const personId = Number(personIdStr)
  if (!personId || !Number.isFinite(personId)) {
    throw new HttpError(400, 'Gwendolyn person is not configured. Set it in Settings.')
  }
  const person = db.select().from(schema.people).where(eq(schema.people.id, personId)).get()
  if (!person) throw new HttpError(400, 'Configured Gwendolyn person no longer exists.')
  if (!person.phoneNumber) throw new HttpError(400, 'Configured Gwendolyn person has no phone number.')

  const {scheduledAt, content} = body as {scheduledAt?: string; content?: string}
  if (!scheduledAt) throw new HttpError(400, 'scheduledAt is required')
  const scheduledDate = new Date(scheduledAt)
  if (isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
    throw new HttpError(400, 'Scheduled time must be in the future')
  }
  const scheduledAtUtc = scheduledDate.toISOString().replace('T', ' ').slice(0, 19)

  const url = buildDevoVideoUrl(devotional.date)
  const messageContent = (content && content.trim()) || url

  const message = db
    .insert(schema.messages)
    .values({
      content: messageContent,
      renderedPreview: messageContent,
      totalRecipients: 1,
      skippedCount: 0,
      status: 'scheduled',
      scheduledAt: scheduledAtUtc,
    })
    .returning()
    .get()

  db.insert(schema.messageRecipients)
    .values({
      messageId: message.id,
      personId: person.id,
      renderedContent: messageContent,
      status: 'pending',
    })
    .run()

  return {messageId: message.id, url, scheduledAt: scheduledAtUtc}
}

/** DELETE /api/gwendolyn-devotions/:id */
export function deleteGwendolynDevotional(id: number): {success: true} {
  getRowOr404(id)
  db.delete(table).where(eq(table.id, id)).run()
  return {success: true}
}
