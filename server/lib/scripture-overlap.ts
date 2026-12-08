import {type ResolveFailure, referenceFromVerses, resolveReference, verseKey} from './bible-text.js'

// Whether a candidate Scripture reference repeats an earlier one (plans/central-flock-mcp.md,
// decisions 5 and 19). References are expanded to single verses of the AKJV text (ranges, comma
// lists, a whole chapter for "Psalm 23"), so two references overlap when they share one verse,
// however each was written. Same chapter with no shared verse is a warning, not an overlap.

export interface ResolvedReference {
  /** The reference as written. */
  reference: string
  /** Its canonical form: full book name, Chapter:Verse, hyphenated ranges, "Psalm" for one psalm. */
  canonical: string
  verses: ReadonlySet<number>
  /** "Book Chapter" for each chapter it touches. */
  chapters: ReadonlySet<string>
}

export type ReferenceResult =
  {ok: true; value: ResolvedReference} | {ok: false; reason: ResolveFailure; message: string}

const chapterOf = (verse: number) => {
  const key = verseKey(verse)
  return `${key.book === 'Psalms' ? 'Psalm' : key.book} ${key.chapter}`
}

export function resolveForOverlap(reference: string): ReferenceResult {
  const resolved = resolveReference(reference)
  if (!resolved.ok) return resolved
  return {
    ok: true,
    value: {
      reference,
      canonical: resolved.canonical,
      verses: new Set(resolved.verses),
      chapters: new Set(resolved.verses.map(chapterOf)),
    },
  }
}

export type Overlap =
  /** At least one verse in common: `shared` names them, e.g. "Luke 2:25-26". */
  | {kind: 'overlap'; shared: string}
  /** The same chapter, but no verse in common: `chapter` names it, e.g. "Luke 2". */
  | {kind: 'same-chapter'; chapter: string}

/** How `candidate` relates to an earlier reference, or null when they are in different chapters. */
export function compareReferences(candidate: ResolvedReference, earlier: ResolvedReference): Overlap | null {
  const shared = [...candidate.verses].filter((v) => earlier.verses.has(v))
  if (shared.length) return {kind: 'overlap', shared: referenceFromVerses(shared)}
  const chapter = [...candidate.chapters].find((c) => earlier.chapters.has(c))
  return chapter ? {kind: 'same-chapter', chapter} : null
}

/**
 * Every earlier use `candidate` overlaps or shares a chapter with, overlaps first. `earlier` is any
 * list of already resolved references with whatever the caller needs to name them (a devotion's
 * number and date, a pool Passage).
 */
export function findOverlaps<T extends {resolved: ResolvedReference}>(
  candidate: ResolvedReference,
  earlier: readonly T[],
): (T & {overlap: Overlap})[] {
  const found: (T & {overlap: Overlap})[] = []
  for (const use of earlier) {
    const overlap = compareReferences(candidate, use.resolved)
    if (overlap) found.push({...use, overlap})
  }
  return found.sort((a, b) => (a.overlap.kind === b.overlap.kind ? 0 : a.overlap.kind === 'overlap' ? -1 : 1))
}
