import {and, asc, desc, eq, like, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {pageParam} from '../lib/paging.js'
import {isUniqueConstraintError} from '../lib/route-helpers.js'
import {buildQuoteContext, generateSermonSocial, normalizeTranscript} from './sermon-social.js'

// Sermons and their generated social content: list, detail, create (with generation), metadata edits,
// transcript replacement, regeneration, quote/reflection curation and promoting a quote into the
// Quote corpus. Served by server/routes/sermons.ts (Express, the legacy entry) and, under TanStack
// Start, by the server functions in src/lib/server-fns/sermons.functions.ts. The sermon pipeline's
// hand-off (server/webhooks/sermons.ts) runs runGeneration from here too. Expected failures throw
// HttpError with the status and message /api answered with.
//
// Generation holds the request open until Claude answers, as the Express route did. Nothing is kept
// in memory: an interrupted generation leaves `generatedAt` null, which recoverUngeneratedSermons
// (server/webhooks/sermons.ts) picks up at boot.

export function speakerName(firstName: string | null, lastName: string | null): string {
  return [firstName, lastName].filter(Boolean).join(' ').trim() || 'Unknown'
}

function loadSermonRow(id: number) {
  return db
    .select({
      id: schema.sermons.id,
      serviceTimeId: schema.sermons.serviceTimeId,
      serviceTimeName: schema.serviceTimes.name,
      sermonDate: schema.sermons.sermonDate,
      speakerPersonId: schema.sermons.speakerPersonId,
      speakerFirstName: schema.people.firstName,
      speakerLastName: schema.people.lastName,
      title: schema.sermons.title,
      series: schema.sermons.series,
      bigIdea: schema.sermons.bigIdea,
      transcript: schema.sermons.transcript,
      generatedAt: schema.sermons.generatedAt,
      generationModel: schema.sermons.generationModel,
      generationDurationMs: schema.sermons.generationDurationMs,
      createdAt: schema.sermons.createdAt,
    })
    .from(schema.sermons)
    .innerJoin(schema.serviceTimes, eq(schema.serviceTimes.id, schema.sermons.serviceTimeId))
    .innerJoin(schema.people, eq(schema.people.id, schema.sermons.speakerPersonId))
    .where(eq(schema.sermons.id, id))
    .get()
}

// Wipe every generated artifact for a sermon. Re-upload and regenerate are both destructive by
// design — see docs/adr/0019 (replacing a transcript invalidates Social Quote offsets).
function clearGenerated(sermonId: number): void {
  db.delete(schema.sermonSocialQuotes).where(eq(schema.sermonSocialQuotes.sermonId, sermonId)).run()
  db.delete(schema.sermonReflections).where(eq(schema.sermonReflections.sermonId, sermonId)).run()
  db.delete(schema.sermonScriptures).where(eq(schema.sermonScriptures.sermonId, sermonId)).run()
}

export async function runGeneration(sermonId: number, transcript: string): Promise<{skippedQuotes: number}> {
  const result = await generateSermonSocial(transcript)

  clearGenerated(sermonId)

  if (result.quotes.length > 0) {
    db.insert(schema.sermonSocialQuotes)
      .values(result.quotes.map((q) => ({...q, sermonId})))
      .run()
  }
  if (result.reflections.length > 0) {
    db.insert(schema.sermonReflections)
      .values(result.reflections.map((r) => ({...r, sermonId})))
      .run()
  }
  if (result.scriptures.length > 0) {
    db.insert(schema.sermonScriptures)
      .values(result.scriptures.map((s) => ({...s, sermonId})))
      .run()
  }

  db.update(schema.sermons)
    .set({
      bigIdea: result.bigIdea,
      generatedAt: sql`datetime('now')`,
      generationModel: result.model,
      generationDurationMs: result.durationMs,
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.sermons.id, sermonId))
    .run()

  return {skippedQuotes: result.skippedQuotes}
}

/** The list's paging, as GET /api/sermons read its query string. */
export function sermonListPaging(query: {page?: unknown; pageSize?: unknown; q?: unknown; series?: unknown}) {
  return {
    page: pageParam(query.page, 1),
    pageSize: pageParam(query.pageSize, 25, 100),
    q: String(query.q ?? '').trim(),
    series: String(query.series ?? '').trim(),
  }
}

/** GET /api/sermons: sermon list with generated counts. */
export function listSermons(query: {page?: unknown; pageSize?: unknown; q?: unknown; series?: unknown}) {
  const {page, pageSize, q, series} = sermonListPaging(query)

  const conditions = []
  if (q) conditions.push(like(schema.sermons.title, `%${q}%`))
  if (series) conditions.push(eq(schema.sermons.series, series))
  const where = conditions.length > 0 ? and(...conditions) : undefined

  const totalRow = db
    .select({count: sql<number>`count(*)`})
    .from(schema.sermons)
    .where(where)
    .get()

  const rows = db
    .select({
      id: schema.sermons.id,
      sermonDate: schema.sermons.sermonDate,
      title: schema.sermons.title,
      series: schema.sermons.series,
      bigIdea: schema.sermons.bigIdea,
      generatedAt: schema.sermons.generatedAt,
      serviceTimeName: schema.serviceTimes.name,
      speakerFirstName: schema.people.firstName,
      speakerLastName: schema.people.lastName,
      quoteCount: sql<number>`(SELECT count(*) FROM sermon_social_quotes WHERE sermon_id = ${schema.sermons.id})`,
      reflectionCount: sql<number>`(SELECT count(*) FROM sermon_reflections WHERE sermon_id = ${schema.sermons.id})`,
    })
    .from(schema.sermons)
    .innerJoin(schema.serviceTimes, eq(schema.serviceTimes.id, schema.sermons.serviceTimeId))
    .innerJoin(schema.people, eq(schema.people.id, schema.sermons.speakerPersonId))
    .where(where)
    .orderBy(desc(schema.sermons.sermonDate), desc(schema.sermons.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all()

  return {
    data: rows.map((r) => ({...r, speaker: speakerName(r.speakerFirstName, r.speakerLastName)})),
    total: totalRow?.count ?? 0,
    page,
    pageSize,
  }
}

/** GET /api/sermons/series: distinct series names for the filter dropdown. */
export function listSermonSeries(): string[] {
  const rows = db
    .selectDistinct({series: schema.sermons.series})
    .from(schema.sermons)
    .orderBy(asc(schema.sermons.series))
    .all()
  return rows.map((r) => r.series).filter((s): s is string => !!s)
}

export interface CreateSermonBody {
  serviceTimeId: number
  sermonDate: string
  speakerPersonId: number
  title?: string
  series?: string
  transcript: string
}

/** POST /api/sermons (201): create a sermon and generate its social content. */
export async function createSermon(body: CreateSermonBody): Promise<{id: number; skippedQuotes: number}> {
  const {serviceTimeId, sermonDate, speakerPersonId, title, series, transcript} = body

  if (!serviceTimeId || !sermonDate || !speakerPersonId || !transcript?.trim()) {
    throw new HttpError(400, 'serviceTimeId, sermonDate, speakerPersonId and transcript are required')
  }

  const normalized = normalizeTranscript(transcript)

  let sermonId: number
  try {
    const inserted = db
      .insert(schema.sermons)
      .values({
        serviceTimeId,
        sermonDate,
        speakerPersonId,
        title: title?.trim() || null,
        series: series?.trim() || null,
        transcript: normalized,
      })
      .returning({id: schema.sermons.id})
      .get()
    sermonId = inserted!.id
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'A sermon already exists for that service time and date')
    }
    throw error
  }

  const {skippedQuotes} = await runGeneration(sermonId, normalized)
  return {id: sermonId, skippedQuotes}
}

/** GET /api/sermons/:id: the sermon plus everything generated from it. */
export function getSermon(id: number) {
  const sermon = loadSermonRow(id)
  if (!sermon) throw new HttpError(404, 'Not found')

  // Hearted first, then unused before used, then the model's Rank tier (high → low), then its
  // within-batch order. The preacher's pick always outranks the model's.
  const tierRank = (col: string) => sql`CASE ${sql.raw(col)} WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END`

  const quotes = db
    .select()
    .from(schema.sermonSocialQuotes)
    .where(eq(schema.sermonSocialQuotes.sermonId, id))
    .orderBy(
      desc(schema.sermonSocialQuotes.favorite),
      asc(schema.sermonSocialQuotes.used),
      tierRank('rank_tier'),
      asc(schema.sermonSocialQuotes.rankOrder),
    )
    .all()

  const reflections = db
    .select()
    .from(schema.sermonReflections)
    .where(eq(schema.sermonReflections.sermonId, id))
    .orderBy(
      desc(schema.sermonReflections.favorite),
      asc(schema.sermonReflections.used),
      tierRank('rank_tier'),
      asc(schema.sermonReflections.rankOrder),
    )
    .all()

  const scriptures = db
    .select()
    .from(schema.sermonScriptures)
    .where(eq(schema.sermonScriptures.sermonId, id))
    .orderBy(asc(schema.sermonScriptures.sortOrder))
    .all()

  const {speakerFirstName, speakerLastName, ...rest} = sermon
  return {
    ...rest,
    speaker: speakerName(speakerFirstName, speakerLastName),
    quotes,
    reflections,
    scriptures,
  }
}

/** PATCH /api/sermons/:id: metadata only. Transcript changes go through replaceSermonTranscript. */
export function updateSermon(id: number, body: Record<string, unknown>): {success: boolean} {
  const {serviceTimeId, sermonDate, speakerPersonId, title, series} = body

  const updates: Record<string, unknown> = {updatedAt: sql`datetime('now')`}
  if (typeof serviceTimeId === 'number') updates.serviceTimeId = serviceTimeId
  if (typeof sermonDate === 'string') updates.sermonDate = sermonDate
  if (typeof speakerPersonId === 'number') updates.speakerPersonId = speakerPersonId
  if (title !== undefined) updates.title = String(title).trim() || null
  if (series !== undefined) updates.series = String(series).trim() || null

  try {
    const {changes} = db.update(schema.sermons).set(updates).where(eq(schema.sermons.id, id)).run()
    if (changes === 0) throw new HttpError(404, 'Not found')
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'A sermon already exists for that service time and date')
    }
    throw error
  }
  return {success: true}
}

/**
 * POST /api/sermons/:id/transcript: replace the transcript. Destructive: offsets no longer point
 * anywhere, so every generated artifact is discarded and regenerated.
 */
export async function replaceSermonTranscript(
  id: number,
  body: {transcript?: string},
): Promise<{success: boolean; skippedQuotes: number}> {
  const {transcript} = body
  if (!transcript?.trim()) throw new HttpError(400, 'transcript is required')

  const existing = db.select({id: schema.sermons.id}).from(schema.sermons).where(eq(schema.sermons.id, id)).get()
  if (!existing) throw new HttpError(404, 'Not found')

  const normalized = normalizeTranscript(transcript)
  db.update(schema.sermons)
    .set({transcript: normalized, updatedAt: sql`datetime('now')`})
    .where(eq(schema.sermons.id, id))
    .run()

  const {skippedQuotes} = await runGeneration(id, normalized)
  return {success: true, skippedQuotes}
}

/** POST /api/sermons/:id/regenerate: destructive re-run against the stored transcript. */
export async function regenerateSermon(id: number): Promise<{success: boolean; skippedQuotes: number}> {
  const sermon = db
    .select({transcript: schema.sermons.transcript})
    .from(schema.sermons)
    .where(eq(schema.sermons.id, id))
    .get()
  if (!sermon) throw new HttpError(404, 'Not found')

  const {skippedQuotes} = await runGeneration(id, sermon.transcript)
  return {success: true, skippedQuotes}
}

/** DELETE /api/sermons/:id */
export function deleteSermon(id: number): {success: boolean} {
  const {changes} = db.delete(schema.sermons).where(eq(schema.sermons.id, id)).run()
  if (changes === 0) throw new HttpError(404, 'Not found')
  return {success: true}
}

/** GET /api/sermons/:id/quotes/:quoteId/context: Quote Context, derived from offsets, never stored. */
export function getSermonQuoteContext(
  id: number,
  quoteId: number,
): {available: boolean; before: string; quote: string; after: string} {
  const sermon = db
    .select({transcript: schema.sermons.transcript})
    .from(schema.sermons)
    .where(eq(schema.sermons.id, id))
    .get()
  const quote = db.select().from(schema.sermonSocialQuotes).where(eq(schema.sermonSocialQuotes.id, quoteId)).get()

  if (!sermon || !quote || quote.sermonId !== id) throw new HttpError(404, 'Not found')
  if (quote.startOffset === null || quote.endOffset === null) {
    return {available: false, before: '', quote: quote.verbatimText, after: ''}
  }

  return {available: true, ...buildQuoteContext(sermon.transcript, quote.startOffset, quote.endOffset)}
}

/** The columns a curation edit sets, from `{edited, used, favorite}`; none means "Nothing to update". */
export function curationUpdates(edited: unknown, used: unknown, favorite: unknown): Record<string, unknown> {
  const updates: Record<string, unknown> = {}
  if (edited !== undefined) updates.edited = edited === null ? null : String(edited).trim() || null
  if (typeof used === 'boolean') updates.used = used
  if (typeof favorite === 'boolean') updates.favorite = favorite
  if (Object.keys(updates).length === 0) throw new HttpError(400, 'Nothing to update')
  return updates
}

/** PATCH /api/sermons/:id/quotes/:quoteId: edited_text, used and favorite. verbatim_text is never writable. */
export function updateSermonQuote(
  id: number,
  quoteId: number,
  body: {editedText?: string | null; used?: boolean; favorite?: boolean},
): {success: boolean} {
  const {edited, ...rest} = curationUpdates(body.editedText, body.used, body.favorite)
  const updates = edited === undefined ? rest : {editedText: edited, ...rest}
  const {changes} = db
    .update(schema.sermonSocialQuotes)
    .set(updates)
    .where(and(eq(schema.sermonSocialQuotes.id, quoteId), eq(schema.sermonSocialQuotes.sermonId, id)))
    .run()
  if (changes === 0) throw new HttpError(404, 'Not found')
  return {success: true}
}

/**
 * POST /api/sermons/:id/quotes/:quoteId/promote (201): copy a Social Quote into the sermon-prep Quote
 * corpus. author is the speaker, so the /api/quotes/authors filter separates his own preaching from
 * the Spurgeon / Bob Jones corpus for free.
 */
export function promoteSermonQuote(id: number, quoteId: number): {quoteId: number} {
  const sermon = loadSermonRow(id)
  const quote = db.select().from(schema.sermonSocialQuotes).where(eq(schema.sermonSocialQuotes.id, quoteId)).get()
  if (!sermon || !quote || quote.sermonId !== id) throw new HttpError(404, 'Not found')
  if (quote.promotedQuoteId) throw new HttpError(409, 'Already added to the quote corpus')

  const author = speakerName(sermon.speakerFirstName, sermon.speakerLastName)
  const text = quote.editedText || quote.cleanedText
  const title = sermon.title || `${sermon.serviceTimeName} — ${sermon.sermonDate}`

  const inserted = db
    .insert(schema.quotes)
    .values({
      externalId: `sermon-${id}-quote-${quoteId}`,
      title,
      author,
      capturedBy: author,
      capturedAt: sermon.sermonDate,
      dateDisplay: sermon.sermonDate,
      summary: sermon.bigIdea || title,
      quoteText: text,
      tags: JSON.stringify(sermon.series ? ['sermon', sermon.series] : ['sermon']),
      source: 'sermon',
    })
    .returning({id: schema.quotes.id})
    .get()

  db.update(schema.sermonSocialQuotes)
    .set({promotedQuoteId: inserted!.id})
    .where(eq(schema.sermonSocialQuotes.id, quoteId))
    .run()

  return {quoteId: inserted!.id}
}

/** PATCH /api/sermons/:id/reflections/:reflectionId: edited_body, used and favorite. */
export function updateSermonReflection(
  id: number,
  reflectionId: number,
  body: {editedBody?: string | null; used?: boolean; favorite?: boolean},
): {success: boolean} {
  const {edited, ...rest} = curationUpdates(body.editedBody, body.used, body.favorite)
  const updates = edited === undefined ? rest : {editedBody: edited, ...rest}
  const {changes} = db
    .update(schema.sermonReflections)
    .set(updates)
    .where(and(eq(schema.sermonReflections.id, reflectionId), eq(schema.sermonReflections.sermonId, id)))
    .run()
  if (changes === 0) throw new HttpError(404, 'Not found')
  return {success: true}
}
