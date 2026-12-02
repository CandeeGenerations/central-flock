import {and, asc, desc, eq, or, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {parseReference, referenceKeys} from '../lib/bible-reference.js'

// Devotion statistics and scripture usage: the dashboard, the speaker breakdown and the scripture
// lookups. Served by /api/devotions (Express, the legacy entry) and by the server functions in
// src/lib/server-fns/devotions.functions.ts.

type DevotionRow = typeof schema.devotions.$inferSelect

/** GET /api/devotions/stats: the dashboard. */
export function getDevotionStats() {
  const total = db
    .select({count: sql<number>`count(*)`})
    .from(schema.devotions)
    .get()!.count

  const byType = db
    .select({
      type: schema.devotions.devotionType,
      count: sql<number>`count(*)`,
    })
    .from(schema.devotions)
    .groupBy(schema.devotions.devotionType)
    .all()

  const bySpeaker = db
    .select({
      speaker: schema.devotions.guestSpeaker,
      count: sql<number>`count(*)`,
    })
    .from(schema.devotions)
    .where(eq(schema.devotions.devotionType, 'guest'))
    .groupBy(schema.devotions.guestSpeaker)
    .all()

  // Completion rate window: from the first of the current month onward.
  // Past devotions are considered "shipped" and don't affect the rate; this-month-and-future
  // shows in-flight progress without letting old completed backlog dilute it.
  const now = new Date()
  const windowStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`

  const completionRates = db
    .select({
      total: sql<number>`count(*)`,
      produced: sql<number>`sum(case when ${schema.devotions.produced} = 1 then 1 else 0 end)`,
      rendered: sql<number>`sum(case when ${schema.devotions.rendered} = 1 then 1 else 0 end)`,
      youtube: sql<number>`sum(case when ${schema.devotions.youtube} = 1 then 1 else 0 end)`,
      facebookInstagram: sql<number>`sum(case when ${schema.devotions.facebookInstagram} = 1 then 1 else 0 end)`,
      podcast: sql<number>`sum(case when ${schema.devotions.podcast} = 1 then 1 else 0 end)`,
    })
    .from(schema.devotions)
    .where(sql`${schema.devotions.date} >= ${windowStart}`)
    .get()!

  const byYear = db
    .select({
      year: sql<string>`substr(${schema.devotions.date}, 1, 4)`,
      count: sql<number>`count(*)`,
    })
    .from(schema.devotions)
    .groupBy(sql`substr(${schema.devotions.date}, 1, 4)`)
    .orderBy(asc(sql`substr(${schema.devotions.date}, 1, 4)`))
    .all()

  const latestNumber =
    db
      .select({max: sql<number>`max(${schema.devotions.number})`})
      .from(schema.devotions)
      .get()?.max || 0

  // Next-up incomplete devotions: sort by date ascending from window start,
  // so the soonest upcoming work appears first.
  const recentIncomplete = db
    .select()
    .from(schema.devotions)
    .where(
      and(
        sql`${schema.devotions.date} >= ${windowStart}`,
        or(
          eq(schema.devotions.produced, false),
          eq(schema.devotions.rendered, false),
          eq(schema.devotions.youtube, false),
          eq(schema.devotions.facebookInstagram, false),
          eq(schema.devotions.podcast, false),
        ),
      ),
    )
    .orderBy(asc(schema.devotions.date))
    .limit(10)
    .all()

  const windowTotal = completionRates.total
  const rate = (n: number) => (windowTotal > 0 ? Math.round((n / windowTotal) * 100) : 0)
  return {
    total,
    byType,
    bySpeaker,
    completionRates: {
      produced: rate(completionRates.produced),
      rendered: rate(completionRates.rendered),
      youtube: rate(completionRates.youtube),
      facebookInstagram: rate(completionRates.facebookInstagram),
      podcast: rate(completionRates.podcast),
      windowStart,
      windowTotal,
    },
    byYear,
    latestNumber,
    recentIncomplete,
  }
}

function nonRevisitsWithReference() {
  return and(sql`${schema.devotions.bibleReference} IS NOT NULL`, sql`${schema.devotions.devotionType} != 'revisit'`)
}

/** Verse keys used by more than one devotion, most used first, optionally filtered by text. */
export function mostUsedScriptures(
  rows: Pick<DevotionRow, 'id' | 'bibleReference'>[],
  search: unknown,
  limit: unknown,
): {reference: string; count: number}[] {
  const refMap = new Map<string, Set<number>>()
  for (const d of rows) {
    if (!d.bibleReference) continue
    for (const ref of parseReference(d.bibleReference)) {
      for (const key of referenceKeys(ref)) {
        if (!refMap.has(key)) refMap.set(key, new Set())
        refMap.get(key)!.add(d.id)
      }
    }
  }

  let results = [...refMap.entries()]
    .map(([reference, ids]) => ({reference, count: ids.size}))
    .filter((r) => r.count > 1)
    .sort((a, b) => b.count - a.count)

  if (search && typeof search === 'string') {
    const s = search.toLowerCase()
    results = results.filter((r) => r.reference.toLowerCase().includes(s))
  }

  return results.slice(0, Number(limit))
}

/** GET /api/devotions/stats/scriptures: most used scriptures (parsed + normalized), revisits excluded. */
export function getScriptureStats(query: {search?: unknown; limit?: unknown}) {
  const {search, limit = '50'} = query
  const all = db.select().from(schema.devotions).where(nonRevisitsWithReference()).all()
  return mostUsedScriptures(all, search, limit)
}

/** GET /api/devotions/scriptures/duplicates: every verse key more than one devotion used. */
export function getDuplicateScriptures() {
  const all = db
    .select()
    .from(schema.devotions)
    .where(nonRevisitsWithReference())
    .orderBy(asc(schema.devotions.number))
    .all()

  const refMap = new Map<
    string,
    {
      id: number
      number: number
      date: string
      devotionType: string
      guestSpeaker: string | null
      bibleReference: string
    }[]
  >()
  for (const d of all) {
    if (!d.bibleReference) continue
    for (const ref of parseReference(d.bibleReference)) {
      for (const key of referenceKeys(ref)) {
        if (!refMap.has(key)) refMap.set(key, [])
        const group = refMap.get(key)!
        if (!group.some((e) => e.id === d.id)) {
          group.push({
            id: d.id,
            number: d.number,
            date: d.date,
            devotionType: d.devotionType,
            guestSpeaker: d.guestSpeaker,
            bibleReference: d.bibleReference,
          })
        }
      }
    }
  }

  return [...refMap.entries()]
    .filter(([, devos]) => devos.length > 1)
    .map(([reference, devotions]) => ({reference, count: devotions.length, devotions}))
    .sort((a, b) => b.count - a.count)
}

/**
 * Group the devotions whose reference matches `search` (by verse key, or by text as a fallback) by
 * the first matching verse key, largest group first. Each entry carries its root original's number.
 */
export function lookupScriptureMatches(rows: DevotionRow[], search: string) {
  // Parse the search term into reference keys
  const searchKeys = new Set(parseReference(search).flatMap((r) => referenceKeys(r)))

  // Also do a simple text match as fallback
  const searchLower = search.toLowerCase()

  // For each devotion, compute its "rootOriginal" = last entry of chain for revisits,
  // else its own number. Used by callers to group by chain lineage.
  const rootOriginalOf = (d: DevotionRow): number | null => {
    if (d.devotionType !== 'revisit') return d.number
    if (!d.referencedDevotions) return null
    try {
      const chain = JSON.parse(d.referencedDevotions) as number[]
      return chain.length > 0 ? chain[chain.length - 1] : null
    } catch {
      return null
    }
  }

  // Build matches: group by normalized verse key
  const groups = new Map<
    string,
    {
      id: number
      number: number
      date: string
      devotionType: string
      guestSpeaker: string | null
      bibleReference: string
      originalNumber: number | null
    }[]
  >()

  for (const d of rows) {
    if (!d.bibleReference) continue

    const devoKeys = parseReference(d.bibleReference).flatMap((r) => referenceKeys(r))
    const matchedKeys = devoKeys.filter((k) => searchKeys.has(k))

    // Also check text match
    const textMatch = d.bibleReference.toLowerCase().includes(searchLower)

    if (matchedKeys.length > 0 || textMatch) {
      const groupKey = matchedKeys.length > 0 ? matchedKeys[0] : d.bibleReference
      if (!groups.has(groupKey)) groups.set(groupKey, [])
      // Avoid duplicate entries in the same group
      const existing = groups.get(groupKey)!
      if (!existing.some((e) => e.id === d.id)) {
        existing.push({
          id: d.id,
          number: d.number,
          date: d.date,
          devotionType: d.devotionType,
          guestSpeaker: d.guestSpeaker,
          bibleReference: d.bibleReference,
          originalNumber: rootOriginalOf(d),
        })
      }
    }
  }

  return [...groups.entries()]
    .map(([reference, devotions]) => ({reference, count: devotions.length, devotions}))
    .sort((a, b) => b.count - a.count)
}

/** GET /api/devotions/scriptures/lookup: verse usage with parsed matching. */
export function lookupScripture(query: {search?: unknown; includeRevisits?: unknown}) {
  const {search, includeRevisits} = query
  if (!search || typeof search !== 'string' || search.length < 2) return []

  const includeRev = includeRevisits === 'true'
  const all = db
    .select()
    .from(schema.devotions)
    .where(
      and(
        sql`${schema.devotions.bibleReference} IS NOT NULL`,
        ...(includeRev ? [] : [sql`${schema.devotions.devotionType} != 'revisit'`]),
      ),
    )
    .orderBy(asc(schema.devotions.number))
    .all()

  return lookupScriptureMatches(all, search)
}

/** GET /api/devotions/stats/speakers: devotions per speaker ('Main' for non-guests), overall and per year. */
export function getSpeakerStats() {
  const speakers = db
    .select({
      speaker: sql<string>`COALESCE(${schema.devotions.guestSpeaker}, 'Main')`,
      count: sql<number>`count(*)`,
    })
    .from(schema.devotions)
    .groupBy(sql`COALESCE(${schema.devotions.guestSpeaker}, 'Main')`)
    .orderBy(desc(sql`count(*)`))
    .all()

  const byYear = db
    .select({
      speaker: sql<string>`COALESCE(${schema.devotions.guestSpeaker}, 'Main')`,
      year: sql<string>`substr(${schema.devotions.date}, 1, 4)`,
      count: sql<number>`count(*)`,
    })
    .from(schema.devotions)
    .groupBy(sql`COALESCE(${schema.devotions.guestSpeaker}, 'Main')`, sql`substr(${schema.devotions.date}, 1, 4)`)
    .orderBy(asc(sql`substr(${schema.devotions.date}, 1, 4)`))
    .all()

  return {speakers, byYear}
}
