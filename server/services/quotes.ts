import {db, schema, sqlite} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {type MusicResult, runMusicSearch} from './music-search.js'
import {extractCitedAuthor} from './quote-parser.js'
import {computeQuoteResearch, rehydrateSearch, runQuoteResearch, serializeQuoteResults} from './quote-research.js'
import {QuoteTagsParseError, generateQuoteTags} from './quote-tags.js'

// The Quote corpus and topic research: the list, one quote, manual create/edit/delete, AI tags, and
// saved research searches with their quote and music portions. Served by server/routes/quotes.ts
// (Express, the legacy entry) and, under TanStack Start, by the server functions in
// src/lib/server-fns/quotes.functions.ts. Quotes captured elsewhere arrive through
// server/webhooks/quotes.ts, which shares extractCitedAuthor. Expected failures throw HttpError with
// the status and message /api answered with. The AI calls hold the request open until they finish,
// as the Express routes did; nothing is kept in memory.

type Query = Record<string, unknown>

/** Paging as the list routes read it: page ≥ 1, pageSize clamped to 1–100 (default `size`). */
export function paging(query: Query, size: number): {page: number; pageSize: number} {
  return {
    page: Math.max(1, parseInt(String(query.page ?? '1'))),
    pageSize: Math.min(100, Math.max(1, parseInt(String(query.pageSize ?? String(size))))),
  }
}

/** An `:id` the routes read with parseInt: NaN answers 400 "Invalid id". */
function validId(id: number): number {
  if (isNaN(id)) throw new HttpError(400, 'Invalid id')
  return id
}

export interface QuoteRow {
  id: number
  externalId: string
  title: string
  author: string
  capturedBy: string
  capturedAt: string
  dateDisplay: string
  summary: string
  quoteText: string
  tags: string[]
  source: 'n8n' | 'import' | 'manual' | 'sermon'
  createdAt: string | null
  updatedAt: string | null
}

const QUOTE_COLUMNS = `id, external_id AS externalId, title, author, captured_by AS capturedBy,
                captured_at AS capturedAt, date_display AS dateDisplay, summary,
                quote_text AS quoteText, tags, source, created_at AS createdAt, updated_at AS updatedAt`

function withTags(row: Record<string, unknown>): QuoteRow {
  return {...row, tags: JSON.parse(row.tags as string) as string[]} as QuoteRow
}

/** GET /api/quotes/authors: distinct authors for the filter dropdown. */
export function listQuoteAuthors(): string[] {
  const rows = sqlite.prepare(`SELECT DISTINCT author FROM quotes ORDER BY author ASC`).all() as {author: string}[]
  return rows.map((r) => r.author)
}

/** GET /api/quotes/searches: recent research searches, paginated. */
export function listQuoteSearches(query: Query) {
  const {page, pageSize} = paging(query, 20)
  const q = String(query.q ?? '').trim()
  const offset = (page - 1) * pageSize

  let whereClause = ''
  const params: unknown[] = []
  if (q) {
    whereClause = `WHERE topic LIKE ?`
    params.push(`%${q}%`)
  }

  const countRow = sqlite.prepare(`SELECT COUNT(*) AS count FROM quote_searches ${whereClause}`).get(...params) as {
    count: number
  }

  const rows = sqlite
    .prepare(
      `SELECT id, topic, created_at AS createdAt, model,
                CASE WHEN results IS NULL THEN 0 ELSE json_array_length(results) END AS resultCount,
                (results IS NOT NULL) AS hasQuotes,
                (music_results IS NOT NULL) AS hasMusic
         FROM quote_searches ${whereClause}
         ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset) as {
    id: number
    topic: string
    createdAt: string
    model: string | null
    resultCount: number
    hasQuotes: number
    hasMusic: number
  }[]

  return {
    searches: rows.map((r) => ({...r, hasQuotes: !!r.hasQuotes, hasMusic: !!r.hasMusic})),
    total: countRow.count,
    page,
    pageSize,
    totalPages: Math.ceil(countRow.count / pageSize),
  }
}

/** GET /api/quotes/searches/:id: one search, rehydrated. */
export function getQuoteSearch(rawId: number) {
  const id = validId(rawId)
  const row = sqlite
    .prepare(
      `SELECT id, topic, synthesis, results, model, music_results AS musicResults, created_at AS createdAt
         FROM quote_searches WHERE id = ?`,
    )
    .get(id) as
    | {
        id: number
        topic: string
        synthesis: string | null
        results: string | null
        model: string | null
        musicResults: string | null
        createdAt: string
      }
    | undefined

  if (!row) throw new HttpError(404, 'Search not found')
  // musicResults is the stored JSON of runMusicSearch's results.
  const search = rehydrateSearch(row)
  return {...search, musicResults: search.musicResults as MusicResult[] | null}
}

/** DELETE /api/quotes/searches/:id */
export function deleteQuoteSearch(rawId: number): {ok: boolean} {
  const id = validId(rawId)
  const result = sqlite.prepare(`DELETE FROM quote_searches WHERE id = ?`).run(id)
  if (result.changes === 0) throw new HttpError(404, 'Search not found')
  return {ok: true}
}

/**
 * POST /api/quotes/research: AI topic research, the quote portion inline. The music portion runs
 * separately (runQuoteSearchMusic). At least one toggle must be on; music-only creates a row with
 * just the topic.
 */
export async function researchQuoteTopic(body: {topic?: unknown; includeQuotes?: boolean; includeMusic?: boolean}) {
  const {topic, includeQuotes = true, includeMusic = true} = body
  if (!topic || typeof topic !== 'string' || !topic.trim()) throw new HttpError(400, 'topic is required')
  if (!includeQuotes && !includeMusic) {
    throw new HttpError(400, 'at least one of includeQuotes or includeMusic must be true')
  }

  if (includeQuotes) return runQuoteResearch(topic.trim())

  // Music-only: create the row with just the topic; the client fires the music phase next.
  const inserted = db
    .insert(schema.quoteSearches)
    .values({topic: topic.trim()})
    .returning({id: schema.quoteSearches.id})
    .get()
  return {searchId: inserted!.id, synthesis: null, results: [], candidateCount: 0, durationMs: 0}
}

function searchTopic(id: number): string {
  const row = sqlite.prepare(`SELECT topic FROM quote_searches WHERE id = ?`).get(id) as {topic: string} | undefined
  if (!row) throw new HttpError(404, 'Search not found')
  return row.topic
}

/** POST /api/quotes/searches/:id/music: the music portion for an existing search. */
export async function runQuoteSearchMusic(rawId: number) {
  const id = validId(rawId)
  const topic = searchTopic(id)

  const start = Date.now()
  const {model, results: musicResults} = await runMusicSearch(topic)
  const durationMs = Date.now() - start

  sqlite
    .prepare(
      `UPDATE quote_searches
         SET music_results = ?, music_model = ?, music_searched_at = datetime('now', 'localtime'), music_duration_ms = ?
         WHERE id = ?`,
    )
    .run(JSON.stringify(musicResults), model, durationMs, id)

  return {musicResults}
}

/** POST /api/quotes/searches/:id/quotes: the quote portion for an existing (music-only) search. */
export async function runQuoteSearchQuotes(rawId: number) {
  const id = validId(rawId)
  const topic = searchTopic(id)

  const {synthesis, results, model, candidateCount, durationMs} = await computeQuoteResearch(topic)
  sqlite
    .prepare(
      `UPDATE quote_searches
         SET synthesis = ?, results = ?, model = ?, candidate_count = ?, duration_ms = ?
         WHERE id = ?`,
    )
    .run(synthesis, serializeQuoteResults(results), model, candidateCount, durationMs, id)

  return {synthesis, results, candidateCount, durationMs}
}

/**
 * POST /api/quotes/ai-tags: summary and tags for a quote. A reply that doesn't parse answers 500
 * with the raw text next to the message (unreported, as before).
 */
export async function aiTagQuote(body: {quoteText?: unknown}) {
  const {quoteText} = body
  if (!quoteText || typeof quoteText !== 'string' || !quoteText.trim()) {
    throw new HttpError(400, 'quoteText is required')
  }
  try {
    return await generateQuoteTags(quoteText)
  } catch (err) {
    if (!(err instanceof QuoteTagsParseError)) throw err
    throw new HttpError(500, err.message, {raw: err.raw})
  }
}

/** GET /api/quotes: the list, paginated, with search and filters. */
export function listQuotes(query: Query) {
  const {page, pageSize} = paging(query, 20)
  const q = String(query.q ?? '').trim()
  const author = String(query.author ?? '').trim()
  const dateFrom = String(query.dateFrom ?? '').trim()
  const dateTo = String(query.dateTo ?? '').trim()
  const sortField = String(query.sort ?? 'capturedAt')
  const sortDir = String(query.dir ?? 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc'
  const offset = (page - 1) * pageSize

  const conditions: string[] = []
  const params: unknown[] = []

  if (q) {
    // Use FTS if available, else LIKE fallback
    try {
      const ftsQuery = q.split(/\s+/).filter(Boolean).join(' OR ')
      const ftsIds = (
        sqlite.prepare(`SELECT rowid FROM quotes_fts WHERE quotes_fts MATCH ? LIMIT 1000`).all(ftsQuery) as {
          rowid: number
        }[]
      ).map((r) => r.rowid)
      if (ftsIds.length > 0) {
        conditions.push(`id IN (${ftsIds.map(() => '?').join(',')})`)
        params.push(...ftsIds)
      } else {
        // No FTS hits — force empty result
        conditions.push('1=0')
      }
    } catch {
      conditions.push(`(title LIKE ? OR author LIKE ? OR summary LIKE ? OR quote_text LIKE ?)`)
      params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
    }
  }

  if (author) {
    conditions.push(`author = ?`)
    params.push(author)
  }
  if (dateFrom) {
    conditions.push(`captured_at >= ?`)
    params.push(dateFrom)
  }
  if (dateTo) {
    conditions.push(`captured_at <= ?`)
    params.push(dateTo + 'T23:59:59')
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const allowedSort: Record<string, string> = {
    title: 'title',
    author: 'author',
    capturedAt: 'captured_at',
    dateDisplay: 'date_display',
    createdAt: 'created_at',
  }
  const orderCol = allowedSort[sortField] ?? 'captured_at'
  const orderDir = sortDir === 'asc' ? 'ASC' : 'DESC'

  const countRow = sqlite.prepare(`SELECT COUNT(*) AS count FROM quotes ${whereClause}`).get(...params) as {
    count: number
  }

  const rows = sqlite
    .prepare(
      `SELECT ${QUOTE_COLUMNS}
         FROM quotes ${whereClause}
         ORDER BY ${orderCol} ${orderDir}
         LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset) as Record<string, unknown>[]

  return {
    quotes: rows.map(withTags),
    total: countRow.count,
    page,
    pageSize,
    totalPages: Math.ceil(countRow.count / pageSize),
  }
}

/** GET /api/quotes/:id */
export function getQuote(rawId: number): QuoteRow {
  const id = validId(rawId)
  const row = sqlite.prepare(`SELECT ${QUOTE_COLUMNS} FROM quotes WHERE id = ?`).get(id) as
    Record<string, unknown> | undefined
  if (!row) throw new HttpError(404, 'Quote not found')
  return withTags(row)
}

export interface QuoteBody {
  title?: string
  author?: string
  capturedBy?: string
  dateDisplay?: string
  summary?: string
  quoteText?: string
  tags?: string[]
}

/** POST /api/quotes (201): manual create. */
export function createQuote(body: QuoteBody): {id: number} {
  if (!body.title || !body.summary || !body.quoteText) {
    throw new HttpError(400, 'title, summary, and quoteText are required')
  }

  // Resolve author: cited author from ◇ line takes priority
  const citedAuthor = extractCitedAuthor(body.quoteText)
  const author = citedAuthor ?? body.author ?? 'Unknown'
  const capturedBy = body.capturedBy ?? body.author ?? 'Tyler Candee'
  const dateDisplay =
    body.dateDisplay ?? new Date().toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'})
  const now = new Date()
  const capturedAt = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19)

  // Generate a unique externalId for manual quotes
  const externalId = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  const result = db
    .insert(schema.quotes)
    .values({
      externalId,
      title: body.title,
      author,
      capturedBy,
      capturedAt,
      dateDisplay,
      summary: body.summary,
      quoteText: body.quoteText,
      tags: JSON.stringify(body.tags ?? []),
      source: 'manual',
    })
    .returning({id: schema.quotes.id})
    .get()

  return {id: result!.id}
}

const UPDATE_COLUMNS: [keyof QuoteBody, string][] = [
  ['title', 'title'],
  ['author', 'author'],
  ['capturedBy', 'captured_by'],
  ['dateDisplay', 'date_display'],
  ['summary', 'summary'],
  ['quoteText', 'quote_text'],
  ['tags', 'tags'],
]

/** PATCH /api/quotes/:id */
export function updateQuote(rawId: number, body: QuoteBody): {ok: boolean} {
  const id = validId(rawId)

  const existing = sqlite.prepare(`SELECT id FROM quotes WHERE id = ?`).get(id)
  if (!existing) throw new HttpError(404, 'Quote not found')

  const updates: string[] = []
  const params: unknown[] = []
  for (const [field, column] of UPDATE_COLUMNS) {
    if (body[field] === undefined) continue
    updates.push(`${column} = ?`)
    params.push(field === 'tags' ? JSON.stringify(body.tags) : body[field])
  }

  if (updates.length === 0) throw new HttpError(400, 'No fields to update')

  updates.push(`updated_at = datetime('now', 'localtime')`)
  params.push(id)

  sqlite.prepare(`UPDATE quotes SET ${updates.join(', ')} WHERE id = ?`).run(...params)
  return {ok: true}
}

/** DELETE /api/quotes/:id */
export function deleteQuote(rawId: number): {ok: boolean} {
  const id = validId(rawId)
  const result = sqlite.prepare(`DELETE FROM quotes WHERE id = ?`).run(id)
  if (result.changes === 0) throw new HttpError(404, 'Quote not found')
  return {ok: true}
}
