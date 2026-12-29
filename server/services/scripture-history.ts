import {and, asc, gte, isNotNull, lte, ne, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {plannedDateOf} from '../lib/planned-date.js'
import {type ResolvedReference, findOverlaps, resolveForOverlap} from '../lib/scripture-overlap.js'

// The Scripture history the Grok devotion bot reads before proposing new Passages
// (plans/central-flock-mcp.md, decisions 4–6 and 19): every reference used in a Devotion except
// revisits, plus every Passage in the pool, used or not. The history tool lists it without talking
// points, to stay small; the check tool compares candidate references with it verse by verse and
// returns each earlier use's talking points, so new points can say something different.
//
// Revisits are left out everywhere: a revisit repeats an earlier devotion by design, so counting it
// would make one use look like many (decision 6).

type DevotionType = 'original' | 'favorite' | 'guest'

export interface HistoryFilters {
  /** A guest speaker's name, e.g. "Tyler" (case-insensitive). */
  speaker?: string
  type?: DevotionType
  /** YYYY-MM-DD, inclusive. */
  from?: string
  to?: string
  /** Pool Passages are listed unless this is false. */
  includePool?: boolean
}

export interface DevotionUse {
  source: 'devotion'
  number: number
  date: string
  type: DevotionType
  speaker: string | null
  title: string | null
  reference: string
  subcode: string | null
}

export interface PoolUse {
  source: 'pool'
  passageId: number
  title: string
  reference: string
  /** available: still in the pool; used: given to a Devotion. */
  state: 'available' | 'used'
  recorded: boolean
  /** The day it was written for (YYYY-MM-DD), if any. */
  plannedDate: string | null
  subcode: string | null
}

export type ScriptureUse = DevotionUse | PoolUse

interface StoredUse {
  use: ScriptureUse
  talkingPoints: string | null
}

function loadUses(filters: HistoryFilters = {}): StoredUse[] {
  const d = schema.devotions
  const conditions = [ne(d.devotionType, 'revisit'), isNotNull(d.bibleReference), sql`trim(${d.bibleReference}) != ''`]
  if (filters.type) conditions.push(sql`${d.devotionType} = ${filters.type}`)
  if (filters.speaker) conditions.push(sql`lower(${d.guestSpeaker}) = lower(${filters.speaker.trim()})`)
  if (filters.from) conditions.push(gte(d.date, filters.from))
  if (filters.to) conditions.push(lte(d.date, filters.to))

  const devotions: StoredUse[] = db
    .select()
    .from(d)
    .where(and(...conditions))
    .orderBy(asc(d.date), asc(d.number))
    .all()
    .map((row) => ({
      use: {
        source: 'devotion',
        number: row.number,
        date: row.date,
        type: row.devotionType as DevotionType,
        speaker: row.guestSpeaker,
        title: row.title,
        reference: row.bibleReference!.trim(),
        subcode: row.subcode?.trim() || null,
      },
      talkingPoints: row.talkingPoints,
    }))

  const pool: StoredUse[] =
    filters.includePool === false
      ? []
      : db
          .select()
          .from(schema.generatedPassages)
          .orderBy(asc(schema.generatedPassages.id))
          .all()
          .map((row) => ({
            use: {
              source: 'pool',
              passageId: row.id,
              title: row.title,
              reference: row.bibleReference.trim(),
              state: row.used || row.devotionId ? 'used' : 'available',
              recorded: row.recorded,
              plannedDate: plannedDateOf(row),
              subcode: row.subcode?.trim() || null,
            },
            talkingPoints: row.talkingPoints,
          }))

  return [...devotions, ...pool]
}

/** The get_scripture_history tool: every non-revisit use, oldest first, then the pool. */
export function scriptureHistory(filters: HistoryFilters = {}) {
  const uses = loadUses(filters).map((u) => u.use)
  return {
    count: uses.length,
    note: 'Revisits are left out: they repeat an earlier devotion by design.',
    uses,
  }
}

export const MAX_CHECK_REFERENCES = 20

type EarlierUse = ScriptureUse & {talkingPoints: string | null}

export type ReferenceCheck =
  | {reference: string; ok: false; problem: string}
  | {
      reference: string
      ok: true
      canonical: string
      /** Earlier uses sharing at least one verse, with what was said about it. */
      overlaps: (EarlierUse & {sharedVerses: string})[]
      /** Earlier uses in the same chapter with no verse in common. */
      sameChapter: (ScriptureUse & {chapter: string})[]
    }

/**
 * The check_scripture_references tool: each candidate against the whole history. A shared verse is
 * an overlap and comes with that use's talking points; the same chapter with none shared is listed
 * apart. A reference that doesn't exist in the AKJV, or can't be read, says why.
 */
export function checkScriptureReferences(references: string[]): {checks: ReferenceCheck[]; unreadableHistory: number} {
  const earlier: {resolved: ResolvedReference; stored: StoredUse}[] = []
  let unreadableHistory = 0
  const cache = new Map<string, ReturnType<typeof resolveForOverlap>>()
  for (const stored of loadUses()) {
    const key = stored.use.reference
    if (!cache.has(key)) cache.set(key, resolveForOverlap(key))
    const result = cache.get(key)!
    if (result.ok) earlier.push({resolved: result.value, stored})
    else unreadableHistory++
  }

  const checks = references.map((reference): ReferenceCheck => {
    const candidate = resolveForOverlap(reference)
    if (!candidate.ok) return {reference, ok: false, problem: candidate.message}
    const found = findOverlaps(candidate.value, earlier)
    return {
      reference,
      ok: true,
      canonical: candidate.value.canonical,
      overlaps: found.flatMap(({stored, overlap}) =>
        overlap.kind === 'overlap'
          ? [{...stored.use, talkingPoints: stored.talkingPoints, sharedVerses: overlap.shared}]
          : [],
      ),
      sameChapter: found.flatMap(({stored, overlap}) =>
        overlap.kind === 'same-chapter' ? [{...stored.use, chapter: overlap.chapter}] : [],
      ),
    }
  })
  return {checks, unreadableHistory}
}
