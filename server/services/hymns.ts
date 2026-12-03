import {sqlite} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {
  type HymnSuggestionInput,
  type HymnSuggestionResult,
  type HymnalFilter,
  rehydrateHymnSearch,
  runHymnSuggestion,
} from './hymn-suggestion.js'

// Hymns and Song Service suggestions: the hymn list and one hymn (the Specials song picker), the AI
// suggestion and its saved searches. Served by server/routes/hymns.ts (Express, the legacy entry)
// and, under TanStack Start, by the server functions in src/lib/server-fns/hymns.functions.ts.
// Expected failures throw HttpError with the status and message /api answered with. A suggestion
// holds the request open until Claude answers, as the Express route did; nothing is kept in memory.

type Query = Record<string, unknown>

function validId(id: number): number {
  if (isNaN(id)) throw new HttpError(400, 'Invalid id')
  return id
}

export interface HymnSearchListItem {
  id: number
  title: string
  theme: string
  hymnalFilter: HymnalFilter
  model: string
  durationMs: number
  candidateCount: number
  createdAt: string
}

/** GET /api/hymns/searches: saved suggestion searches, paginated. */
export function listHymnSearches(query: Query) {
  const page = Math.max(1, parseInt(String(query.page ?? '1')))
  const pageSize = Math.min(100, Math.max(1, parseInt(String(query.pageSize ?? '20'))))
  const q = String(query.q ?? '').trim()
  const offset = (page - 1) * pageSize

  let whereClause = ''
  const params: unknown[] = []
  if (q) {
    whereClause = `WHERE title LIKE ? OR theme LIKE ?`
    params.push(`%${q}%`, `%${q}%`)
  }

  const countRow = sqlite.prepare(`SELECT COUNT(*) AS count FROM hymn_searches ${whereClause}`).get(...params) as {
    count: number
  }

  const rows = sqlite
    .prepare(
      `SELECT id, title, theme, hymnal_filter AS hymnalFilter, model, duration_ms AS durationMs,
                candidate_count AS candidateCount, created_at AS createdAt
         FROM hymn_searches ${whereClause}
         ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset) as HymnSearchListItem[]

  return {
    searches: rows,
    total: countRow.count,
    page,
    pageSize,
    totalPages: Math.ceil(countRow.count / pageSize),
  }
}

/** GET /api/hymns/searches/:id: one saved search, rehydrated. */
export function getHymnSearch(rawId: number) {
  const id = validId(rawId)
  const row = sqlite
    .prepare(
      `SELECT id, title, scripture_text AS scriptureText, theme, audience,
                hymnal_filter AS hymnalFilter, sections, model,
                candidate_count AS candidateCount, duration_ms AS durationMs,
                created_at AS createdAt
         FROM hymn_searches WHERE id = ?`,
    )
    .get(id) as
    | {
        id: number
        title: string
        scriptureText: string
        theme: string
        audience: string
        hymnalFilter: HymnalFilter
        sections: string
        model: string
        candidateCount: number
        durationMs: number
        createdAt: string | null
      }
    | undefined

  if (!row) throw new HttpError(404, 'Search not found')
  return rehydrateHymnSearch(row)
}

/** DELETE /api/hymns/searches/:id */
export function deleteHymnSearch(rawId: number): {ok: boolean} {
  const id = validId(rawId)
  const result = sqlite.prepare(`DELETE FROM hymn_searches WHERE id = ?`).run(id)
  if (result.changes === 0) throw new HttpError(404, 'Search not found')
  return {ok: true}
}

/** The suggestion's input, trimmed and checked as POST /api/hymns/suggest checked it. */
export function suggestionInput(body: {
  title?: string
  scriptureText?: string
  theme?: string
  audience?: string
  hymnalFilter?: HymnalFilter
}): HymnSuggestionInput {
  const title = body.title?.trim()
  const scriptureText = body.scriptureText?.trim()
  const theme = body.theme?.trim()
  const audience = body.audience?.trim()

  if (!title || !scriptureText || !theme || !audience) {
    throw new HttpError(400, 'title, scriptureText, theme, and audience are all required')
  }

  const hymnalFilter = body.hymnalFilter ?? 'both'
  if (hymnalFilter !== 'burgundy' && hymnalFilter !== 'silver' && hymnalFilter !== 'both') {
    throw new HttpError(400, 'hymnalFilter must be burgundy, silver, or both')
  }
  return {title, scriptureText, theme, audience, hymnalFilter}
}

/** POST /api/hymns/suggest: AI hymn suggestions for a sermon. */
export function suggestHymns(body: Parameters<typeof suggestionInput>[0]): Promise<HymnSuggestionResult> {
  return runHymnSuggestion(suggestionInput(body))
}

export interface HymnRow {
  id: number
  book: 'burgundy' | 'silver'
  number: number
  title: string
  firstLine: string | null
  refrainLine: string | null
  author: string | null
  composer: string | null
  tune: string | null
  meter: string | null
  topics: string[]
  scriptureRefs: string[]
  notes: string | null
}

const HYMN_COLUMNS = `id, book, number, title, first_line AS firstLine, refrain_line AS refrainLine,
                author, composer, tune, meter, topics, scripture_refs AS scriptureRefs, notes`

function hymnRow(r: Record<string, unknown>): HymnRow {
  return {
    ...r,
    topics: JSON.parse(String(r.topics ?? '[]')) as string[],
    scriptureRefs: JSON.parse(String(r.scriptureRefs ?? '[]')) as string[],
  } as HymnRow
}

/** GET /api/hymns: the hymn list, paginated (the Specials song picker reads every page). */
export function listHymns(query: Query) {
  const page = Math.max(1, parseInt(String(query.page ?? '1')))
  const pageSize = Math.min(200, Math.max(1, parseInt(String(query.pageSize ?? '50'))))
  const q = String(query.q ?? '').trim()
  const book = String(query.book ?? '').trim()
  const offset = (page - 1) * pageSize

  const conditions: string[] = []
  const params: unknown[] = []
  if (q) {
    conditions.push(`(title LIKE ? OR first_line LIKE ? OR refrain_line LIKE ?)`)
    params.push(`%${q}%`, `%${q}%`, `%${q}%`)
  }
  if (book === 'burgundy' || book === 'silver') {
    conditions.push(`book = ?`)
    params.push(book)
  }
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const countRow = sqlite.prepare(`SELECT COUNT(*) AS count FROM hymns ${whereClause}`).get(...params) as {
    count: number
  }

  const rows = sqlite
    .prepare(
      `SELECT ${HYMN_COLUMNS}
         FROM hymns ${whereClause}
         ORDER BY book ASC, number ASC
         LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset) as Record<string, unknown>[]

  return {
    hymns: rows.map(hymnRow),
    total: countRow.count,
    page,
    pageSize,
    totalPages: Math.ceil(countRow.count / pageSize),
  }
}

/** GET /api/hymns/:id: one hymn (the Specials hymn picker). */
export function getHymn(rawId: number): HymnRow {
  const id = validId(rawId)
  const row = sqlite.prepare(`SELECT ${HYMN_COLUMNS} FROM hymns WHERE id = ?`).get(id) as
    Record<string, unknown> | undefined
  if (!row) throw new HttpError(404, 'Hymn not found')
  return hymnRow(row)
}
