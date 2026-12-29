import {asc, eq, inArray, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {parseReference, referenceKeys} from '../lib/bible-reference.js'
import {HttpError} from '../lib/http-error.js'
import {describeTouched, recordDevotionChange} from './devotion-history.js'

// Revisit chains and the data-quality audit for Devotions. A revisit's `referencedDevotions` is a
// JSON list of earlier devotion numbers, nearest parent first and its root original last; its
// `chainIgnores` lists numbers the user has said don't belong. Served by the server
// functions in src/lib/server-fns/devotions.functions.ts.

type DevotionRow = typeof schema.devotions.$inferSelect

/** The columns the chain checks read. */
export type ChainRow = Pick<
  DevotionRow,
  'id' | 'number' | 'date' | 'devotionType' | 'bibleReference' | 'referencedDevotions' | 'chainIgnores'
>

/** A JSON list of numbers from a chain column; anything unreadable is an empty chain. */
export function parseChain(raw: string | null): number[] {
  if (!raw) return []
  try {
    return JSON.parse(raw) as number[]
  } catch {
    return []
  }
}

function verseKeysOf(reference: string): Set<string> {
  return new Set(parseReference(reference).flatMap((r) => referenceKeys(r)))
}

type VerseEntry = {number: number; date: string; type: string}

// verseKey -> devotions (originals, favorites, revisits; never guests) whose reference covers it.
function buildVerseIndex(rows: ChainRow[]): Map<string, VerseEntry[]> {
  const verseIndex = new Map<string, VerseEntry[]>()
  for (const d of rows) {
    if (!d.bibleReference || d.devotionType === 'guest') continue
    for (const k of verseKeysOf(d.bibleReference)) {
      if (!verseIndex.has(k)) verseIndex.set(k, [])
      verseIndex.get(k)!.push({number: d.number, date: d.date, type: d.devotionType})
    }
  }
  return verseIndex
}

/**
 * Earlier devotions sharing a verse with revisit `d` that its chain should hold: same lineage (root
 * original) only, other originals suppressed once one is in the chain. `stopAtFirst` returns as soon
 * as one is found that is neither in the chain nor ignored.
 */
function missingPriors(
  d: ChainRow,
  verseIndex: Map<string, VerseEntry[]>,
  byNum: Map<number, ChainRow>,
  stopAtFirst: boolean,
): VerseEntry[] {
  const keys = verseKeysOf(d.bibleReference!)
  const chain = parseChain(d.referencedDevotions)
  const currentOriginal = chain.length > 0 ? chain[chain.length - 1] : null
  const originalInChain = chain.some((n) => {
    const ancestor = byNum.get(n)
    return ancestor ? ancestor.devotionType !== 'revisit' : false
  })
  const chainSet = new Set(chain)
  const ignoreSet = new Set(parseChain(d.chainIgnores))
  const rootOriginalOf = (c: ChainRow): number | null => {
    if (c.devotionType !== 'revisit') return c.number
    const cChain = parseChain(c.referencedDevotions)
    return cChain.length > 0 ? cChain[cChain.length - 1] : null
  }

  const found = new Map<number, VerseEntry>()
  for (const k of keys) {
    for (const e of verseIndex.get(k) || []) {
      if (e.number === d.number) continue
      if (e.date > d.date) continue
      if (e.date === d.date && e.number >= d.number) continue
      if (chainSet.has(e.number)) continue
      if (ignoreSet.has(e.number)) continue
      if (currentOriginal != null) {
        const candidate = byNum.get(e.number)
        const cOriginal = candidate ? rootOriginalOf(candidate) : null
        if (cOriginal != null && cOriginal !== currentOriginal) continue
      }
      if (originalInChain && e.type !== 'revisit') continue
      found.set(e.number, e)
      if (stopAtFirst) return [...found.values()]
    }
  }
  return [...found.values()]
}

/** Ids of the revisits among `rows` whose chain misses an earlier verse-matching devotion. */
export function revisitIdsWithChainIssues(rows: ChainRow[]): number[] {
  const byNum = new Map(rows.map((d) => [d.number, d]))
  const verseIndex = buildVerseIndex(rows)
  const issueIds: number[] = []
  for (const d of rows) {
    if (d.devotionType !== 'revisit' || !d.bibleReference) continue
    if (verseKeysOf(d.bibleReference).size === 0) continue
    if (missingPriors(d, verseIndex, byNum, true).length > 0) issueIds.push(d.id)
  }
  return issueIds
}

const CHAIN_COLUMNS = {
  id: schema.devotions.id,
  number: schema.devotions.number,
  date: schema.devotions.date,
  devotionType: schema.devotions.devotionType,
  bibleReference: schema.devotions.bibleReference,
  referencedDevotions: schema.devotions.referencedDevotions,
  chainIgnores: schema.devotions.chainIgnores,
}

function chainRowsWithReference(): ChainRow[] {
  return db
    .select(CHAIN_COLUMNS)
    .from(schema.devotions)
    .where(sql`${schema.devotions.bibleReference} IS NOT NULL`)
    .all()
}

/** Ids of revisits that currently have unresolved chain audit issues (the list's chainIssues filter). */
export function computeRevisitsWithChainIssues(): number[] {
  return revisitIdsWithChainIssues(chainRowsWithReference())
}

/**
 * The list page's chain badge: 'issues' or 'ok' for each revisit with a reference, null otherwise.
 * `all` is every devotion with a reference (the verse index is built over the whole table). The
 * badge reads the page row's own chainIgnores; the index's rows come from the same table.
 */
export function chainAuditStatuses<T extends ChainRow>(
  page: T[],
  all: ChainRow[],
): (T & {chainAuditStatus: 'ok' | 'issues' | null})[] {
  const byNum = new Map(all.map((d) => [d.number, d]))
  const verseIndex = buildVerseIndex(all)
  return page.map((d) => {
    if (d.devotionType !== 'revisit' || !d.bibleReference) {
      return {...d, chainAuditStatus: null as 'ok' | 'issues' | null}
    }
    if (verseKeysOf(d.bibleReference).size === 0) return {...d, chainAuditStatus: 'ok' as 'ok' | 'issues' | null}
    const hasIssue = missingPriors(d, verseIndex, byNum, true).length > 0
    return {...d, chainAuditStatus: (hasIssue ? 'issues' : 'ok') as 'ok' | 'issues' | null}
  })
}

/** chainAuditStatuses over the whole table, for one page of the list. */
export function annotateChainAuditStatus<T extends ChainRow>(
  page: T[],
): (T & {chainAuditStatus: 'ok' | 'issues' | null})[] {
  if (!page.some((d) => d.devotionType === 'revisit')) {
    return page.map((d) => ({...d, chainAuditStatus: null as 'ok' | 'issues' | null}))
  }
  return chainAuditStatuses(page, chainRowsWithReference())
}

// --- The audit report --------------------------------------------------------------------------

type LineageIssueType = 'root-not-found' | 'root-is-revisit' | 'inconsistent-root' | 'missing-siblings'

/** Devotion numbers known to be missing on purpose; the audit doesn't flag them. */
const KNOWN_MISSING_NUMBERS = new Set([644, 645])

/** The data-quality report (GET /api/devotions/audit) for `all` devotions sorted by number. */
export function buildDevotionAudit(all: DevotionRow[], today: string) {
  const numbers = new Set(all.map((d) => d.number))
  const minNum = all.length > 0 ? all[0].number : 0
  const maxNum = all.length > 0 ? all[all.length - 1].number : 0

  // Missing numbers in sequence
  const missingNumbers: number[] = []
  for (let i = 1; i <= maxNum; i++) {
    if (!numbers.has(i) && !KNOWN_MISSING_NUMBERS.has(i)) missingNumbers.push(i)
  }

  // Date gaps
  const dates = all.map((d) => d.date).sort()
  const missingDates: {after: string; before: string; days: number}[] = []
  for (let i = 1; i < dates.length; i++) {
    const prev = new Date(dates[i - 1] + 'T12:00:00')
    const curr = new Date(dates[i] + 'T12:00:00')
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24))
    if (diffDays > 1) {
      missingDates.push({after: dates[i - 1], before: dates[i], days: diffDays - 1})
    }
  }

  // Duplicate dates
  const dateCounts = new Map<string, {id: number; number: number}[]>()
  for (const d of all) {
    if (!dateCounts.has(d.date)) dateCounts.set(d.date, [])
    dateCounts.get(d.date)!.push({id: d.id, number: d.number})
  }
  const duplicateDates = [...dateCounts.entries()]
    .filter(([, devos]) => devos.length > 1)
    .map(([date, devotions]) => ({date, devotions}))

  // Missing bible reference (exclude future empty ones)
  const noReference = all
    .filter((d) => !d.bibleReference && d.date <= today)
    .map((d) => ({
      id: d.id,
      number: d.number,
      date: d.date,
      devotionType: d.devotionType,
      guestSpeaker: d.guestSpeaker,
    }))

  // Guest devotions missing guest number
  const guestsNoNumber = all
    .filter((d) => d.devotionType === 'guest' && d.guestNumber == null)
    .map((d) => ({id: d.id, number: d.number, date: d.date, guestSpeaker: d.guestSpeaker}))

  // Guest devotions missing speaker
  const guestsNoSpeaker = all
    .filter((d) => d.devotionType === 'guest' && !d.guestSpeaker)
    .map((d) => ({id: d.id, number: d.number, date: d.date}))

  // Guest number sequence gaps per speaker
  const speakerGaps: {speaker: string; missing: number[]; duplicates: number[]; range: string}[] = []
  for (const speaker of ['Tyler', 'Gabe', 'Ed']) {
    const speakerDevos = all
      .filter((d) => d.guestSpeaker === speaker && d.guestNumber != null)
      .sort((a, b) => a.guestNumber! - b.guestNumber!)

    if (speakerDevos.length === 0) continue

    const nums = speakerDevos.map((d) => d.guestNumber!)
    const min = nums[0]
    const max = nums[nums.length - 1]
    const numSet = new Set(nums)
    const missing: number[] = []
    for (let i = min; i <= max; i++) {
      if (!numSet.has(i)) missing.push(i)
    }
    const dupes = [...new Set(nums.filter((n, i) => nums.indexOf(n) !== i))]

    speakerGaps.push({
      speaker,
      missing,
      duplicates: dupes,
      range: `#${min} - #${max} (${speakerDevos.length} devotions)`,
    })
  }

  // Duplicate scripture references (original, favorite, guest only — not revisits)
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
    if (!d.bibleReference || d.devotionType === 'revisit') continue
    const parsed = parseReference(d.bibleReference)
    for (const ref of parsed) {
      const keys = referenceKeys(ref)
      for (const key of keys) {
        if (!refMap.has(key)) refMap.set(key, [])
        refMap.get(key)!.push({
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
  const duplicateScriptures = [...refMap.entries()]
    .map(([reference, devos]) => {
      // Deduplicate same devotion appearing multiple times (from range expansion)
      const seen = new Set<number>()
      const unique = devos.filter((d) => {
        if (seen.has(d.id)) return false
        seen.add(d.id)
        return true
      })
      return {reference, count: unique.length, devotions: unique}
    })
    .filter((d) => d.count > 1)
    .sort((a, b) => b.count - a.count)

  // Broken revisit chains: revisits whose referencedDevotions doesn't include all
  // prior devotions (original + earlier revisits) sharing any verse key.
  // Guest devotions are excluded — they're not part of the revisit chain model.
  const verseIndex = buildVerseIndex(all)
  for (const arr of verseIndex.values()) arr.sort((a, b) => a.date.localeCompare(b.date))
  const byNum = new Map(all.map((d) => [d.number, d]))

  const brokenChains: {
    id: number
    number: number
    date: string
    bibleReference: string | null
    referencedDevotions: number[]
    missing: VerseEntry[]
  }[] = []
  for (const d of all) {
    if (d.devotionType !== 'revisit' || !d.bibleReference) continue
    if (verseKeysOf(d.bibleReference).size === 0) continue
    const missing = missingPriors(d, verseIndex, byNum, false)
    if (missing.length > 0) {
      missing.sort((a, b) => a.date.localeCompare(b.date))
      brokenChains.push({
        id: d.id,
        number: d.number,
        date: d.date,
        bibleReference: d.bibleReference,
        referencedDevotions: parseChain(d.referencedDevotions),
        missing,
      })
    }
  }
  brokenChains.sort((a, b) => b.number - a.number)

  // Chain lineage issues: checks based on the topology of `referencedDevotions` alone,
  // independent of verse-reference text. Catches the cases where verses have typos /
  // subtle differences that the verse-key audit misses, but the chain still records
  // relationships correctly (or incorrectly).
  //
  // Sub-checks per revisit:
  //   1. `root-not-found` — chain ends at a number that doesn't exist in the DB
  //   2. `root-is-revisit` — chain ends at a revisit instead of an original/guest
  //   3. `inconsistent-root` — an ancestor revisit in the chain points to a different root
  //   4. `missing-siblings` — another revisit sharing the same root original is earlier
  //      in time but not in this revisit's chain (and not explicitly ignored)
  const chainLineageIssues: {
    id: number
    number: number
    date: string
    rootNumber: number | null
    issueType: LineageIssueType
    detail: string
    related: {number: number; date: string}[]
  }[] = []

  // Group revisits by their chain's root-original number (chain[last]).
  const byRoot = new Map<number, DevotionRow[]>()
  for (const d of all) {
    if (d.devotionType !== 'revisit') continue
    const chain = parseChain(d.referencedDevotions)
    if (chain.length === 0) continue
    const root = chain[chain.length - 1]
    if (!byRoot.has(root)) byRoot.set(root, [])
    byRoot.get(root)!.push(d)
  }
  for (const arr of byRoot.values()) arr.sort((a, b) => a.date.localeCompare(b.date))

  for (const d of all) {
    if (d.devotionType !== 'revisit') continue
    const chain = parseChain(d.referencedDevotions)
    if (chain.length === 0) continue
    const rootNum = chain[chain.length - 1]
    const root = byNum.get(rootNum)
    const ignoreSet = new Set(parseChain(d.chainIgnores))

    if (!root) {
      chainLineageIssues.push({
        id: d.id,
        number: d.number,
        date: d.date,
        rootNumber: rootNum,
        issueType: 'root-not-found',
        detail: `Chain ends at #${rootNum}, which doesn't exist in the database.`,
        related: [],
      })
      continue
    }

    if (root.devotionType === 'revisit') {
      chainLineageIssues.push({
        id: d.id,
        number: d.number,
        date: d.date,
        rootNumber: rootNum,
        issueType: 'root-is-revisit',
        detail: `Chain ends at revisit #${rootNum} — should terminate at an original.`,
        related: [{number: rootNum, date: root.date}],
      })
      continue
    }

    const inconsistent: {number: number; date: string; otherRoot: number}[] = []
    for (let i = 0; i < chain.length - 1; i++) {
      const ancestor = byNum.get(chain[i])
      if (!ancestor || ancestor.devotionType !== 'revisit') continue
      const ancestorChain = parseChain(ancestor.referencedDevotions)
      if (ancestorChain.length === 0) continue
      const otherRoot = ancestorChain[ancestorChain.length - 1]
      if (otherRoot !== rootNum) {
        inconsistent.push({number: ancestor.number, date: ancestor.date, otherRoot})
      }
    }
    if (inconsistent.length > 0) {
      chainLineageIssues.push({
        id: d.id,
        number: d.number,
        date: d.date,
        rootNumber: rootNum,
        issueType: 'inconsistent-root',
        detail: `Chain mixes lineages: ${inconsistent.map((x) => `#${x.number} → root #${x.otherRoot}`).join(', ')}`,
        related: inconsistent.map((x) => ({number: x.number, date: x.date})),
      })
      continue
    }

    const siblings = byRoot.get(rootNum) ?? []
    const chainSet = new Set(chain)
    const missing = siblings.filter(
      (s) => s.number !== d.number && s.date < d.date && !chainSet.has(s.number) && !ignoreSet.has(s.number),
    )
    if (missing.length > 0) {
      chainLineageIssues.push({
        id: d.id,
        number: d.number,
        date: d.date,
        rootNumber: rootNum,
        issueType: 'missing-siblings',
        detail: `Missing ${missing.length} earlier sibling${missing.length === 1 ? '' : 's'} sharing root original #${rootNum}`,
        related: missing.map((s) => ({number: s.number, date: s.date})),
      })
    }
  }
  chainLineageIssues.sort((a, b) => b.number - a.number)

  // Revisit/original verse mismatch: each revisit's bible reference should share
  // at least one verse key with the original at the end of its chain. If it doesn't,
  // either the chain was linked to the wrong original or the reference drifted.
  const mismatchedRevisits: {
    id: number
    number: number
    date: string
    bibleReference: string
    originalNumber: number
    originalDate: string
    originalBibleReference: string | null
  }[] = []
  for (const d of all) {
    if (d.devotionType !== 'revisit' || !d.bibleReference) continue
    const chain = parseChain(d.referencedDevotions)
    if (chain.length === 0) continue
    const original = byNum.get(chain[chain.length - 1])
    if (!original || original.devotionType === 'revisit' || !original.bibleReference) continue

    const revisitKeys = verseKeysOf(d.bibleReference)
    const originalKeys = verseKeysOf(original.bibleReference)
    if (revisitKeys.size === 0 || originalKeys.size === 0) continue

    let overlap = false
    for (const k of revisitKeys) {
      if (originalKeys.has(k)) {
        overlap = true
        break
      }
    }
    if (!overlap) {
      mismatchedRevisits.push({
        id: d.id,
        number: d.number,
        date: d.date,
        bibleReference: d.bibleReference,
        originalNumber: original.number,
        originalDate: original.date,
        originalBibleReference: original.bibleReference,
      })
    }
  }
  mismatchedRevisits.sort((a, b) => b.number - a.number)

  const {guestReairIssues, possibleGuestReairs} = auditGuestReairs(all)

  const issueCount =
    missingNumbers.length +
    missingDates.length +
    duplicateDates.length +
    noReference.length +
    guestsNoNumber.length +
    guestsNoSpeaker.length +
    speakerGaps.reduce((sum, s) => sum + s.missing.length + s.duplicates.length, 0) +
    brokenChains.length +
    mismatchedRevisits.length +
    chainLineageIssues.length +
    guestReairIssues.length +
    possibleGuestReairs.length

  return {
    missingNumbers,
    missingDates,
    duplicateDates,
    noReference,
    guestsNoNumber,
    guestsNoSpeaker,
    speakerGaps,
    duplicateScriptures,
    brokenChains,
    mismatchedRevisits,
    chainLineageIssues,
    guestReairIssues,
    possibleGuestReairs,
    totalDevotions: all.length,
    numberRange: {min: minNum, max: maxNum},
    issueCount,
  }
}

// --- Guest re-airs ------------------------------------------------------------------------------
//
// A guest devotional aired again is still a guest (it keeps its own guest number), with
// `referencedDevotions` naming the earlier airings of that speaker's devotional, nearest first.

/** Days between two ISO dates. */
function daysBetween(later: string, earlier: string): number {
  return Math.round((Date.parse(later + 'T12:00:00Z') - Date.parse(earlier + 'T12:00:00Z')) / 86_400_000)
}

export type GuestReairIssueType = 'not-found' | 'not-same-speaker' | 'out-of-order' | 'root-is-reair' | 'verse-mismatch'

type GuestAuditRow = Pick<
  DevotionRow,
  | 'id'
  | 'number'
  | 'date'
  | 'devotionType'
  | 'guestSpeaker'
  | 'guestNumber'
  | 'subcode'
  | 'bibleReference'
  | 'referencedDevotions'
  | 'chainIgnores'
  | 'talkingPoints'
>

const sameVerses = (a: Set<string>, b: Set<string>) => a.size > 0 && a.size === b.size && [...a].every((k) => b.has(k))

/**
 * Guest re-airs whose chain is wrong (`guestReairIssues`), and unlinked guest devotionals that look
 * like a re-air of an earlier one by the same speaker (`possibleGuestReairs`): a subcode naming it
 * ("#981"), or the same verses aired earlier. One with AI talking points is a new recording, never suggested. Numbers in `chainIgnores` are never suggested.
 */
export function auditGuestReairs(all: GuestAuditRow[]) {
  const byNum = new Map(all.map((d) => [d.number, d]))
  const guests = all.filter((d) => d.devotionType === 'guest').sort((a, b) => a.date.localeCompare(b.date))

  const guestReairIssues: {
    id: number
    number: number
    date: string
    guestSpeaker: string | null
    issueType: GuestReairIssueType
    detail: string
  }[] = []
  for (const d of guests) {
    const chain = parseChain(d.referencedDevotions)
    if (chain.length === 0) continue
    const issue = (issueType: GuestReairIssueType, detail: string) =>
      guestReairIssues.push({id: d.id, number: d.number, date: d.date, guestSpeaker: d.guestSpeaker, issueType, detail})

    const missing = chain.filter((n) => !byNum.has(n))
    if (missing.length > 0) {
      issue('not-found', `Re-air of ${missing.map((n) => `#${n}`).join(', ')}, which doesn't exist.`)
      continue
    }
    const members = chain.map((n) => byNum.get(n)!)
    const others = members.filter((m) => m.devotionType !== 'guest' || m.guestSpeaker !== d.guestSpeaker)
    if (others.length > 0) {
      issue(
        'not-same-speaker',
        `${others.map((m) => `#${m.number}`).join(', ')} ${others.length === 1 ? "isn't" : "aren't"} a guest devotional by ${d.guestSpeaker ?? 'the same speaker'}.`,
      )
      continue
    }
    let prev = d.date
    const late = members.find((m) => {
      const bad = m.date >= prev
      prev = m.date
      return bad
    })
    if (late) {
      issue('out-of-order', `#${late.number} (${late.date}) is out of date order; list the nearest airing first.`)
      continue
    }
    const root = members[members.length - 1]
    const rootChain = parseChain(root.referencedDevotions)
    if (rootChain.length > 0) {
      issue('root-is-reair', `#${root.number} is itself a re-air of #${rootChain.join(', #')}; add those too.`)
      continue
    }
    const mine = d.bibleReference ? verseKeysOf(d.bibleReference) : new Set<string>()
    const theirs = root.bibleReference ? verseKeysOf(root.bibleReference) : new Set<string>()
    if (mine.size > 0 && theirs.size > 0 && ![...mine].some((k) => theirs.has(k))) {
      issue(
        'verse-mismatch',
        `${d.bibleReference} doesn't share a verse with #${root.number} (${root.bibleReference}).`,
      )
    }
  }
  guestReairIssues.sort((a, b) => b.number - a.number)

  const possibleGuestReairs: {
    id: number
    number: number
    date: string
    guestSpeaker: string | null
    guestNumber: number | null
    bibleReference: string | null
    reason: 'subcode' | 'same-subcode' | 'same-verse'
    daysLater: number
    candidate: {id: number; number: number; date: string; guestNumber: number | null; bibleReference: string | null}
    proposedChain: number[]
  }[] = []
  for (const d of guests) {
    if (parseChain(d.referencedDevotions).length > 0) continue
    // AI talking points mean a fresh recording, never a re-air.
    if (d.talkingPoints?.trim()) continue
    const ignored = new Set(parseChain(d.chainIgnores))
    const usable = (c: GuestAuditRow | undefined): c is GuestAuditRow =>
      !!c &&
      c.devotionType === 'guest' &&
      c.guestSpeaker === d.guestSpeaker &&
      c.number !== d.number &&
      c.date < d.date &&
      !ignored.has(c.number)

    let candidate: GuestAuditRow | undefined
    let reason: 'subcode' | 'same-subcode' | 'same-verse' = 'subcode'
    const named = d.subcode?.trim().match(/^#(\d+)$/)
    if (named && usable(byNum.get(Number(named[1])))) candidate = byNum.get(Number(named[1]))
    if (!candidate && d.bibleReference) {
      const mine = verseKeysOf(d.bibleReference)
      // The nearest earlier airing of the same verses, however long ago; one with the same subcode
      // wins, since a re-aired series keeps its subcodes ("24" in Oct 2025 and again in Oct 2026).
      const matches = guests.filter(
        (c) => usable(c) && !!c.bibleReference && sameVerses(mine, verseKeysOf(c.bibleReference)),
      )
      const subcode = d.subcode?.trim()
      const sameSubcode = subcode ? matches.filter((c) => c.subcode?.trim() === subcode).at(-1) : undefined
      candidate = sameSubcode ?? matches.at(-1)
      reason = sameSubcode ? 'same-subcode' : 'same-verse'
    }
    if (!candidate) continue
    possibleGuestReairs.push({
      id: d.id,
      number: d.number,
      date: d.date,
      guestSpeaker: d.guestSpeaker,
      guestNumber: d.guestNumber,
      bibleReference: d.bibleReference,
      reason,
      daysLater: daysBetween(d.date, candidate.date),
      candidate: {
        id: candidate.id,
        number: candidate.number,
        date: candidate.date,
        guestNumber: candidate.guestNumber,
        bibleReference: candidate.bibleReference,
      },
      proposedChain: [candidate.number, ...parseChain(candidate.referencedDevotions)],
    })
  }
  possibleGuestReairs.sort((a, b) => b.number - a.number)

  return {guestReairIssues, possibleGuestReairs}
}

/**
 * Mark guest devotionals as re-airs of earlier ones by the same speaker: each gets the earlier one
 * and that one's own re-air chain. Runs in one transaction; a bad link fails the whole batch.
 */
function linkGuestReairsUnrecorded(links: {id: number; number: number}[]): {linked: number} {
  if (links.length === 0) throw new HttpError(400, 'Nothing to link')
  return db.transaction((tx) => {
    const rows = links.map(({id, number}) => {
      const d = tx.select().from(schema.devotions).where(eq(schema.devotions.id, id)).get()
      if (!d) throw new HttpError(404, `Devotion ${id} not found`)
      return {d, number}
    })
    // Oldest first, so a re-air of a re-air linked in the same batch picks up the earlier link.
    rows.sort((a, b) => a.d.date.localeCompare(b.d.date) || a.d.number - b.d.number)
    for (const {d, number} of rows) {
      if (d.devotionType !== 'guest') throw new HttpError(400, `#${d.number} isn't a guest devotional`)
      const earlier = tx.select().from(schema.devotions).where(eq(schema.devotions.number, number)).get()
      if (!earlier) throw new HttpError(404, `Devotion #${number} not found`)
      if (earlier.devotionType !== 'guest' || earlier.guestSpeaker !== d.guestSpeaker) {
        throw new HttpError(400, `#${number} isn't a guest devotional by ${d.guestSpeaker ?? 'the same speaker'}`)
      }
      if (earlier.date >= d.date) throw new HttpError(400, `#${number} isn't earlier than #${d.number}`)
      const chain = [earlier.number, ...parseChain(earlier.referencedDevotions)]
      tx.update(schema.devotions)
        .set({referencedDevotions: JSON.stringify(chain), updatedAt: sql`datetime('now')`})
        .where(eq(schema.devotions.id, d.id))
        .run()
    }
    return {linked: links.length}
  })
}

/** GET /api/devotions/audit */
export function getDevotionAudit() {
  const all = db.select().from(schema.devotions).orderBy(asc(schema.devotions.number)).all()
  return buildDevotionAudit(all, new Date().toISOString().slice(0, 10))
}

// --- One revisit's chain -----------------------------------------------------------------------

function getDevotionOr404(id: number): DevotionRow {
  const devotion = db.select().from(schema.devotions).where(eq(schema.devotions.id, id)).get()
  if (!devotion) throw new HttpError(404, 'Devotion not found')
  return devotion
}

const EMPTY_CHAIN_AUDIT = {currentChain: [], proposedChain: [], missing: [], ignored: []}

/** The chain a revisit should have, from earlier devotions sharing a verse (GET /:id/chain-audit). */
export function getChainAudit(id: number): {
  currentChain: number[]
  proposedChain: number[]
  missing: {
    number: number
    id: number
    date: string
    type: string
    bibleReference: string | null
    songName: string | null
  }[]
  ignored: number[]
} {
  const devotion = getDevotionOr404(id)
  if (devotion.devotionType !== 'revisit' || !devotion.bibleReference) return EMPTY_CHAIN_AUDIT

  const keys = verseKeysOf(devotion.bibleReference)
  if (keys.size === 0) return EMPTY_CHAIN_AUDIT

  const currentChain = parseChain(devotion.referencedDevotions)
  // The current devotion's "root original" — the oldest devo in its chain.
  // Used to filter out priors that belong to a different chain lineage.
  const currentOriginal = currentChain.length > 0 ? currentChain[currentChain.length - 1] : null
  const chainSet = new Set(currentChain)

  // Find all prior devotions (originals + revisits, excluding guests) that share
  // any verse key with this devotion
  const all = db
    .select()
    .from(schema.devotions)
    .where(sql`${schema.devotions.bibleReference} IS NOT NULL`)
    .all()

  const byNumber = new Map(all.map((d) => [d.number, d]))
  const rootOriginalOf = (d: (typeof all)[number]): number | null => {
    if (d.devotionType !== 'revisit') return d.number
    const chain = parseChain(d.referencedDevotions)
    return chain.length > 0 ? chain[chain.length - 1] : null
  }

  // If the chain already includes an original-type devo, skip flagging other originals
  // as missing — the user has already asserted the correct original.
  const originalInChain = currentChain.some((n) => {
    const ancestor = byNumber.get(n)
    return ancestor ? ancestor.devotionType !== 'revisit' : false
  })

  const priorMap = new Map<
    number,
    {number: number; id: number; date: string; type: string; bibleReference: string | null; songName: string | null}
  >()
  for (const d of all) {
    if (d.number === devotion.number) continue
    if (d.devotionType === 'guest') continue
    if (d.date > devotion.date) continue
    if (d.date === devotion.date && d.number >= devotion.number) continue
    if (!d.bibleReference) continue
    const dKeys = parseReference(d.bibleReference).flatMap((r) => referenceKeys(r))
    if (!dKeys.some((k) => keys.has(k))) continue

    // Lineage filter: only consider priors that share the same root-original as the current devo.
    if (currentOriginal != null) {
      const dOriginal = rootOriginalOf(d)
      if (dOriginal != null && dOriginal !== currentOriginal) continue
    }

    // Suppress other originals once an original is already in this chain.
    if (originalInChain && d.devotionType !== 'revisit') continue

    priorMap.set(d.number, {
      number: d.number,
      id: d.id,
      date: d.date,
      type: d.devotionType,
      bibleReference: d.bibleReference,
      songName: d.songName,
    })
  }

  const ignores = parseChain(devotion.chainIgnores)
  const ignoreSet = new Set(ignores)

  // Proposed chain: all matching prior devotions (minus ignored) sorted by date DESC,
  // matching the existing chain convention (nearest parent first, original last)
  const sortedPriors = [...priorMap.values()]
    .filter((p) => !ignoreSet.has(p.number))
    .sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number)
  const proposedChain = sortedPriors.map((p) => p.number)

  const missing = sortedPriors.filter((p) => !chainSet.has(p.number))

  return {currentChain, proposedChain, missing, ignored: ignores}
}

/** The numbers to insert from POST /:id/chain-insert's body: `numbers`, or a single `number`. */
export function chainInsertTargets(body: {numbers?: unknown; number?: unknown}): number[] {
  const bodyNumbers: number[] = Array.isArray(body?.numbers)
    ? body.numbers.map((n: unknown) => Number(n))
    : body?.number != null
      ? [Number(body.number)]
      : []
  return [...new Set(bodyNumbers.filter((n) => Number.isFinite(n) && n > 0))]
}

/**
 * Insert devotion numbers into a revisit's chain, and cascade the insert into any ancestor revisit
 * whose date is AFTER the target's date (POST /:id/chain-insert).
 */
function insertIntoChainUnrecorded(
  id: number,
  body: {numbers?: unknown; number?: unknown},
): {updated: number; currentChain: number[]} {
  const targets = chainInsertTargets(body)
  if (targets.length === 0) throw new HttpError(400, 'Provide at least one valid number')

  const current = getDevotionOr404(id)
  if (current.devotionType !== 'revisit') throw new HttpError(400, 'Only revisits can have a chain')

  const targetDevos = db.select().from(schema.devotions).where(inArray(schema.devotions.number, targets)).all()
  if (targetDevos.length !== targets.length) {
    const found = new Set(targetDevos.map((d) => d.number))
    const missing = targets.filter((n) => !found.has(n))
    throw new HttpError(404, `Devotion(s) not found: ${missing.join(', ')}`)
  }
  const today = new Date().toISOString().slice(0, 10)
  const future = targetDevos.find((d) => d.date > today)
  if (future) throw new HttpError(400, `Devotion #${future.number} is a future devotion`)

  const originalChain = parseChain(current.referencedDevotions)

  // Collect all numbers we need dates for: original chain, targets, and every ancestor's chain
  const ancestorRevisits = originalChain.length
    ? db.select().from(schema.devotions).where(inArray(schema.devotions.number, originalChain)).all()
    : []

  const allNumbers = new Set<number>([...targets, ...originalChain])
  for (const a of ancestorRevisits) {
    for (const n of parseChain(a.referencedDevotions)) allNumbers.add(n)
  }

  const allDevos = db
    .select()
    .from(schema.devotions)
    .where(inArray(schema.devotions.number, [...allNumbers]))
    .all()

  const updates = planChainInsert(current, targets, targetDevos, ancestorRevisits, allDevos)

  for (const u of updates) {
    db.update(schema.devotions)
      .set({
        referencedDevotions: JSON.stringify(u.chain),
        updatedAt: sql`datetime('now')`,
      })
      .where(eq(schema.devotions.id, u.id))
      .run()
  }

  return {
    updated: updates.length,
    currentChain: updates.find((u) => u.id === current.id)?.chain ?? originalChain,
  }
}

type ChainPlanRow = Pick<DevotionRow, 'id' | 'number' | 'date' | 'devotionType' | 'referencedDevotions'>

/**
 * The chain writes for inserting `targets` into `current`'s chain: `current` gets every target, and
 * every revisit in the new chain gets the other members dated before it. `allDevos` supplies dates.
 */
export function planChainInsert(
  current: ChainPlanRow,
  targets: number[],
  targetDevos: ChainPlanRow[],
  ancestorRevisits: ChainPlanRow[],
  allDevos: ChainPlanRow[],
): {id: number; chain: number[]}[] {
  const originalChain = parseChain(current.referencedDevotions)
  const byNumber = new Map(allDevos.map((d) => [d.number, d]))
  const targetsByNumber = new Map(targetDevos.map((d) => [d.number, d]))

  // Insert a set of target numbers into a chain at date-sorted positions (newest first)
  const insertSorted = (chain: number[], toAdd: number[]): number[] => {
    const combined = new Set(chain)
    for (const n of toAdd) combined.add(n)
    const entries = [...combined].map((n) => ({
      num: n,
      date: byNumber.get(n)?.date ?? targetsByNumber.get(n)?.date ?? '',
    }))
    entries.sort((a, b) => b.date.localeCompare(a.date) || b.num - a.num)
    return entries.map((e) => e.num)
  }

  const updates: {id: number; chain: number[]}[] = []

  // Always update the current devotion with all targets
  const currentNewChain = insertSorted(originalChain, targets)
  updates.push({id: current.id, chain: currentNewChain})

  // Cascade into every revisit in the new chain (both original ancestors and newly-added
  // targets). Each such revisit R gets every other item from the new chain that is dated
  // before R — ensuring newly-inserted targets like 1321 also receive the older siblings
  // (954, 590) that now belong in their chain.
  const newChainDevotions = new Map<number, ChainPlanRow>()
  for (const d of ancestorRevisits) newChainDevotions.set(d.number, d)
  for (const d of targetDevos) newChainDevotions.set(d.number, d)

  for (const num of currentNewChain) {
    const r = newChainDevotions.get(num)
    if (!r || r.devotionType !== 'revisit' || r.id === current.id) continue

    const applicable = currentNewChain.filter((x) => {
      if (x === num) return false
      const xDate = byNumber.get(x)?.date ?? targetsByNumber.get(x)?.date ?? ''
      return xDate !== '' && xDate < r.date
    })
    if (applicable.length === 0) continue

    const rChain = parseChain(r.referencedDevotions)
    const toAdd = applicable.filter((x) => !rChain.includes(x))
    if (toAdd.length === 0) continue

    updates.push({id: r.id, chain: insertSorted(rChain, toAdd)})
  }
  return updates
}

/**
 * Extend a chain down through any terminal-revisit tail until it lands at an original, then sort it
 * by date, newest first. `byNum` holds every devotion. Cycles in bad data stop the walk.
 */
export function extendChainToRoot(
  originalChain: number[],
  byNum: Map<number, Pick<DevotionRow, 'number' | 'date' | 'devotionType' | 'referencedDevotions'>>,
): {newChain: number[]; resolved: boolean} {
  const newChain: number[] = [...originalChain]
  const seen = new Set(newChain)
  const MAX_ITERATIONS = 50

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const tail = newChain[newChain.length - 1]
    const tailDevo = byNum.get(tail)
    if (!tailDevo || tailDevo.devotionType !== 'revisit') break

    const tailChain = parseChain(tailDevo.referencedDevotions)
    if (tailChain.length === 0) break

    let added = false
    for (const n of tailChain) {
      if (seen.has(n)) continue
      newChain.push(n)
      seen.add(n)
      added = true
    }
    if (!added) break
  }

  // Sanity-sort by date DESC (newest parent first, original last) using all available dates.
  const entries = newChain.map((n) => ({num: n, date: byNum.get(n)?.date ?? ''}))
  entries.sort((a, b) => b.date.localeCompare(a.date) || b.num - a.num)
  const sortedChain = entries.map((e) => e.num)

  const terminal = byNum.get(sortedChain[sortedChain.length - 1])
  return {newChain: sortedChain, resolved: !!terminal && terminal.devotionType !== 'revisit'}
}

/**
 * Heal a chain flagged `root-is-revisit` by the audit: extend it down through any terminal-revisit
 * tail until it lands at an original (POST /:id/chain-fix-root).
 */
function fixChainRootUnrecorded(id: number): {oldChain: number[]; newChain: number[]; resolved: boolean} {
  const current = getDevotionOr404(id)
  if (current.devotionType !== 'revisit') throw new HttpError(400, 'Only revisits can have a chain')

  const originalChain = parseChain(current.referencedDevotions)
  if (originalChain.length === 0) {
    throw new HttpError(400, 'Chain is empty — nothing to extend. Use chain-insert to seed it.')
  }

  const all = db.select().from(schema.devotions).all()
  const {newChain, resolved} = extendChainToRoot(originalChain, new Map(all.map((d) => [d.number, d])))

  db.update(schema.devotions)
    .set({
      referencedDevotions: JSON.stringify(newChain),
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.devotions.id, current.id))
    .run()

  return {oldChain: originalChain, newChain, resolved}
}

function positiveNumbers(value: unknown): number[] {
  return Array.isArray(value)
    ? value.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
    : []
}

/** Add and/or remove numbers from a devotion's chain ignores (POST /:id/chain-ignore). */
function updateChainIgnoresUnrecorded(id: number, body: {add?: unknown; remove?: unknown}): {ignored: number[]} {
  const add = positiveNumbers(body?.add)
  const remove = positiveNumbers(body?.remove)
  if (add.length === 0 && remove.length === 0) throw new HttpError(400, 'Provide add and/or remove arrays')

  const devotion = getDevotionOr404(id)

  const set = new Set(parseChain(devotion.chainIgnores))
  for (const n of add) set.add(n)
  for (const n of remove) set.delete(n)
  const next = [...set].sort((a, b) => a - b)

  db.update(schema.devotions)
    .set({
      chainIgnores: next.length > 0 ? JSON.stringify(next) : null,
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.devotions.id, devotion.id))
    .run()

  return {ignored: next}
}

// --- Repairing chains in bulk -------------------------------------------------------------------

/** Why the repair adds a number: the chain ended at a revisit, a sibling revisit, or a verse match. */
export type ChainRepairReason = 'root' | 'sibling' | 'verse'

export type ChainRepair = {
  id: number
  number: number
  date: string
  bibleReference: string | null
  oldChain: number[]
  newChain: number[]
  added: {number: number; date: string; reason: ChainRepairReason}[]
}

/** A revisit the repair leaves for a person, and why. */
export type ChainRepairSkip = {
  id: number
  number: number
  date: string
  reason: string
  /** For an empty chain with several possible originals: the originals to pick from. */
  choices?: number[]
  /** The empty-chain revisit this one waits on: it clears once that one's chain is set. */
  waitingOn?: number
}

const MAX_REPAIR_PASSES = 10

/**
 * The chain fixes the audit's chain checks call for, for every revisit, without writing anything:
 * a chain that ends at a revisit is extended down to its original (`root-is-revisit`), earlier
 * revisits of the same original are added (`missing-siblings`), and earlier devotions of the same
 * lineage sharing a verse are added (Broken Revisit Chains). A revisit with an empty chain is only
 * seeded when every verse match leads back to one original. A chain whose root doesn't exist or
 * that mixes lineages is left for a person. Numbers in a revisit's chainIgnores are never added,
 * nor devotions dated after `today`. The passes repeat until nothing changes, since one fix (a new
 * root) can call for another (that root's siblings).
 */
export function planChainRepairs(all: ChainRow[], today: string): {repairs: ChainRepair[]; skipped: ChainRepairSkip[]} {
  const work = new Map(all.map((d) => [d.number, {...d}]))
  const verseIndex = buildVerseIndex(all)
  const original = new Map(all.map((d) => [d.number, parseChain(d.referencedDevotions)]))
  const reasons = new Map<number, Map<number, ChainRepairReason>>()
  const skipped = new Map<number, ChainRepairSkip>()
  const waitingOn = new Map<number, number>()

  const revisits = all
    .filter((d) => d.devotionType === 'revisit')
    .sort((a, b) => a.date.localeCompare(b.date) || a.number - b.number)
  const dateOf = (n: number) => work.get(n)?.date ?? ''
  const sortChain = (chain: number[]) => [...new Set(chain)].sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || b - a)
  const rootOf = (n: number): number | null => {
    const d = work.get(n)
    if (!d) return null
    if (d.devotionType !== 'revisit') return d.number
    const chain = parseChain(d.referencedDevotions)
    return chain.length > 0 ? chain[chain.length - 1] : null
  }
  const usable = (d: ChainRow, n: number, ignores: Set<number>) => {
    const candidate = work.get(n)
    return !!candidate && n !== d.number && !ignores.has(n) && candidate.date <= today
  }

  for (let pass = 0; pass < MAX_REPAIR_PASSES; pass++) {
    let changed = false
    for (const r of revisits) {
      const d = work.get(r.number)!
      const ignores = new Set(parseChain(d.chainIgnores))
      let chain = parseChain(d.referencedDevotions)
      const add = (n: number, reason: ChainRepairReason) => {
        if (chain.includes(n)) return
        chain = [...chain, n]
        if (!reasons.has(d.number)) reasons.set(d.number, new Map())
        if (!reasons.get(d.number)!.has(n)) reasons.get(d.number)!.set(n, reason)
      }
      skipped.delete(d.number)
      waitingOn.delete(d.number)

      if (chain.length === 0) {
        // Seed an empty chain only when its verse matches agree on one original.
        if (!d.bibleReference) continue
        // A revisit with an empty chain of its own has no lineage yet, so it can't vouch for one.
        const priors = missingPriors(d, verseIndex, work, false).filter(
          (e) => usable(d, e.number, ignores) && rootOf(e.number) != null,
        )
        if (priors.length === 0) continue
        const roots = [...new Set(priors.map((e) => rootOf(e.number)!))].sort((a, b) => a - b)
        if (roots.length !== 1) {
          skipped.set(d.number, {
            id: d.id,
            number: d.number,
            date: d.date,
            reason: `Empty chain; its verses match ${roots.length} originals. Pick the one it revisits`,
            choices: roots,
          })
          continue
        }
        for (const e of priors) add(e.number, 'verse')
        chain = sortChain(chain)
      }

      // Root: walk down through a chain that ends at a revisit.
      for (let i = 0; i < 50; i++) {
        const tail = work.get(chain[chain.length - 1])
        if (!tail || tail.devotionType !== 'revisit') break
        const before = chain.length
        // Ignored numbers stay out, except the tail's own root: the chain has to end at an original.
        const tailChain = parseChain(tail.referencedDevotions)
        const tailRoot = tailChain[tailChain.length - 1]
        for (const n of tailChain) if (usable(d, n, n === tailRoot ? new Set() : ignores)) add(n, 'root')
        if (chain.length === before) break
        chain = sortChain(chain)
      }

      const rootNumber = chain[chain.length - 1]
      const root = work.get(rootNumber)
      if (!root) {
        skipped.set(d.number, {id: d.id, number: d.number, date: d.date, reason: `Root #${rootNumber} doesn't exist`})
      } else if (root.devotionType === 'revisit') {
        skipped.set(d.number, {
          id: d.id,
          number: d.number,
          date: d.date,
          reason: `Chain still ends at revisit #${rootNumber}`,
        })
      } else if (chain.slice(0, -1).some((n) => work.get(n)?.devotionType === 'revisit' && rootOf(n) !== rootNumber)) {
        skipped.set(d.number, {id: d.id, number: d.number, date: d.date, reason: 'Chain mixes lineages'})
      } else {
        // Siblings: earlier revisits of the same original.
        for (const s of revisits) {
          const sib = work.get(s.number)!
          if (sib.date >= d.date || rootOf(sib.number) !== rootNumber) continue
          if (usable(d, sib.number, ignores)) add(sib.number, 'sibling')
        }
        // Verses: earlier devotions of the same lineage sharing a verse.
        if (d.bibleReference && verseKeysOf(d.bibleReference).size > 0) {
          const withChain = {...d, referencedDevotions: JSON.stringify(chain)}
          for (const e of missingPriors(withChain, verseIndex, work, false)) {
            if (!usable(d, e.number, ignores)) continue
            // An empty-chain revisit would become this chain's root; it waits until its own chain is set.
            if (rootOf(e.number) == null) waitingOn.set(d.number, e.number)
            else add(e.number, 'verse')
          }
        }
      }

      // Only a chain that gained numbers is rewritten (and re-sorted): order alone isn't a fix. A chain
      // left for a person keeps what it has, even if the root walk got partway.
      if (!skipped.has(d.number) && chain.length > parseChain(d.referencedDevotions).length) {
        d.referencedDevotions = JSON.stringify(sortChain(chain))
        changed = true
      }
    }
    if (!changed) break
  }

  for (const [number, blocker] of waitingOn) {
    if (skipped.has(number) || rootOf(blocker) != null) continue
    // A blocker that isn't already a pick (nothing earlier matches it) still needs a person.
    const b = work.get(blocker)!
    if (!skipped.has(blocker)) {
      skipped.set(blocker, {
        id: b.id,
        number: blocker,
        date: b.date,
        reason: 'Empty chain, and nothing earlier matches its verses; set the revisit it repeats by hand',
      })
    }
    const d = work.get(number)!
    skipped.set(number, {
      id: d.id,
      number,
      date: d.date,
      reason: `Also matches revisit #${blocker}, whose chain is empty; set #${blocker}'s chain first`,
      waitingOn: blocker,
    })
  }

  const repairs: ChainRepair[] = []
  for (const r of revisits) {
    const d = work.get(r.number)!
    const oldChain = original.get(r.number) ?? []
    const newChain = parseChain(d.referencedDevotions)
    if (JSON.stringify(oldChain) === JSON.stringify(newChain)) continue
    const why = reasons.get(r.number) ?? new Map<number, ChainRepairReason>()
    repairs.push({
      id: d.id,
      number: d.number,
      date: d.date,
      bibleReference: d.bibleReference,
      oldChain,
      newChain,
      added: newChain
        .filter((n) => !oldChain.includes(n))
        .map((n) => ({number: n, date: dateOf(n), reason: why.get(n) ?? ('verse' as ChainRepairReason)})),
    })
  }
  repairs.sort((a, b) => b.number - a.number)
  return {repairs, skipped: [...skipped.values()].sort((a, b) => b.number - a.number)}
}

/** The chain repairs the audit calls for, as of now (GET /api/devotions/chain-repairs). */
export function getChainRepairPlan() {
  const all = db.select(CHAIN_COLUMNS).from(schema.devotions).all()
  return planChainRepairs(all, new Date().toISOString().slice(0, 10))
}

/**
 * Whether `chain` ends at an original and every revisit in it already ends at that same original, in
 * `byNum`. A chosen fix can lean on another fix (a revisit it adds only reaches the root once its own
 * chain is fixed); if that other fix wasn't written, this one would mix lineages, so it isn't either.
 */
export function chainHoldsTogether(
  chain: number[],
  byNum: Map<number, Pick<ChainRow, 'devotionType' | 'referencedDevotions'>>,
) {
  const rootNumber = chain[chain.length - 1]
  const root = byNum.get(rootNumber)
  if (!root || root.devotionType === 'revisit') return false
  return chain.every((n) => {
    const d = byNum.get(n)
    if (!d) return false
    if (d.devotionType !== 'revisit') return true
    const own = parseChain(d.referencedDevotions)
    return own[own.length - 1] === rootNumber
  })
}

/**
 * Write the chosen repairs (POST /api/devotions/chain-repairs), oldest revisit first. A revisit whose
 * chain changed since the plan was made is `stale`, so a stale page can't undo someone's edit; one that
 * leans on a fix that wasn't written is `blocked` (see chainHoldsTogether).
 */
function applyChainRepairsUnrecorded(repairs: {id: number; oldChain: number[]; newChain: number[]}[]): {
  applied: number[]
  stale: number[]
  blocked: number[]
} {
  const applied: number[] = []
  const stale: number[] = []
  const blocked: number[] = []
  db.transaction((tx) => {
    const rows = tx.select(CHAIN_COLUMNS).from(schema.devotions).all()
    const byId = new Map(rows.map((d) => [d.id, d]))
    const byNum = new Map(rows.map((d) => [d.number, d]))
    const ordered = repairs.toSorted((a, b) => {
      const da = byId.get(a.id)?.date ?? ''
      const dbDate = byId.get(b.id)?.date ?? ''
      return da.localeCompare(dbDate) || (byId.get(a.id)?.number ?? 0) - (byId.get(b.id)?.number ?? 0)
    })
    for (const r of ordered) {
      const current = byId.get(r.id)
      if (!current || current.devotionType !== 'revisit') {
        stale.push(r.id)
        continue
      }
      if (JSON.stringify(parseChain(current.referencedDevotions)) !== JSON.stringify(r.oldChain)) {
        stale.push(r.id)
        continue
      }
      if (!chainHoldsTogether(r.newChain, byNum)) {
        blocked.push(r.id)
        continue
      }
      tx.update(schema.devotions)
        .set({referencedDevotions: JSON.stringify(r.newChain), updatedAt: sql`datetime('now')`})
        .where(eq(schema.devotions.id, r.id))
        .run()
      current.referencedDevotions = JSON.stringify(r.newChain)
      applied.push(r.id)
    }
  })
  return {applied, stale, blocked}
}

/** Link guest re-airs, as one History Change. */
export function linkGuestReairs(links: {id: number; number: number}[]): {linked: number} {
  return recordDevotionChange(
    (_, t) => describeTouched(t, 'Linked re-airs on'),
    {ids: links.map((l) => l.id)},
    () => linkGuestReairsUnrecorded(links),
  )
}

/** Insert into a revisit's chain, as one History Change. */
export function insertIntoChain(
  id: number,
  body: {numbers?: unknown; number?: unknown},
): {updated: number; currentChain: number[]} {
  return recordDevotionChange(
    (_, t) => describeTouched(t, 'Changed the revisit chains of'),
    {ids: 'all'},
    () => insertIntoChainUnrecorded(id, body),
  )
}

/** Extend a revisit's chain to its root, as one History Change. */
export function fixChainRoot(id: number): {oldChain: number[]; newChain: number[]; resolved: boolean} {
  return recordDevotionChange(
    (_, t) => describeTouched(t),
    {ids: [id]},
    () => fixChainRootUnrecorded(id),
  )
}

/** Change a devotion's chain ignores, as one History Change. */
export function updateChainIgnores(id: number, body: {add?: unknown; remove?: unknown}): {ignored: number[]} {
  return recordDevotionChange(
    (_, t) => describeTouched(t),
    {ids: [id]},
    () => updateChainIgnoresUnrecorded(id, body),
  )
}

/** Apply chain repairs, as one History Change. */
export function applyChainRepairs(repairs: {id: number; oldChain: number[]; newChain: number[]}[]): {
  applied: number[]
  stale: number[]
  blocked: number[]
} {
  return recordDevotionChange(
    (_, t) => describeTouched(t, 'Repaired the revisit chains of'),
    {ids: repairs.map((r) => r.id)},
    () => applyChainRepairsUnrecorded(repairs),
  )
}
