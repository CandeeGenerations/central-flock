import {desc, eq, inArray} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {type ScanIssue, validateParsedDevotions} from './devotion-scan-validation.js'

// A Bot reviews the draft devotion schedules: monthly sheets scanned on the Scan page and saved as
// drafts, not yet imported. Reading only: Tyler finishes and imports a draft on the Scan page. Each
// draft comes with the same date and numbering checks the Scan page shows, and says which of its
// devotion numbers are already in the log (importing would overwrite them).

/** A saved row as the Scan page stores it (src/lib/devotion-api.ts → ParsedScanDevotion). */
interface StoredRow {
  date: string
  dayOfWeek?: string | null
  number: number
  devotionType: 'original' | 'favorite' | 'guest' | 'revisit'
  subcode?: string | null
  guestSpeaker?: string | null
  guestNumber?: number | null
  referencedDevotions?: number[]
  bibleReference?: string | null
  songName?: string | null
  generatedTitle?: string
  generatedBibleReference?: string
  generatedTalkingPoints?: string
  generatedPassageId?: number
  generatedRecorded?: boolean
  reusedFromNumber?: number
  flagged?: boolean
  notes?: string | null
}

export interface DraftScheduleRow {
  number: number
  date: string
  /** The weekday as written on the sheet, which may be wrong (the issues say so). */
  dayOfWeek: string | null
  type: StoredRow['devotionType']
  subcode: string | null
  speaker: string | null
  guestNumber: number | null
  /** Revisits: the devotions it re-airs. */
  revisitOf: number[]
  reference: string | null
  songName: string | null
  /** The Passage given to it (a guest devotion), if any. */
  passage: {id: number | null; title: string | null; talkingPoints: string | null; recorded: boolean} | null
  /** A past Tyler devotion this one re-uses instead of a Passage. */
  reusesDevotion: number | null
  notes: string | null
  flagged: boolean
  /** Already in the devotion log: importing the draft overwrites it. */
  alreadyImported: boolean
}

export const scanDraftPath = (id: number) => `/devotions/scan?draft=${id}`

function readRows(data: string): StoredRow[] {
  try {
    const parsed = JSON.parse(data) as {devotions?: unknown}
    return Array.isArray(parsed.devotions) ? (parsed.devotions as StoredRow[]) : []
  } catch {
    return []
  }
}

/** The list_devotion_schedule_drafts tool: every saved draft, newest first. */
export function listScheduleDraftsForBot(origin: string) {
  const drafts = db.select().from(schema.scanDrafts).orderBy(desc(schema.scanDrafts.createdAt)).all()
  return {
    drafts: drafts.map((d) => {
      const rows = readRows(d.data)
      const numbers = rows.map((r) => r.number).filter(Number.isFinite)
      return {
        id: d.id,
        month: d.month,
        year: d.year,
        devotions: rows.length,
        firstNumber: numbers.length ? Math.min(...numbers) : null,
        lastNumber: numbers.length ? Math.max(...numbers) : null,
        savedAt: d.createdAt,
        link: `${origin}${scanDraftPath(d.id)}`,
      }
    }),
  }
}

const text = (value: string | null | undefined) => value?.trim() || null

/**
 * The get_devotion_schedule_draft tool: one draft's rows in devotion order, with the Scan page's date
 * and numbering issues. Without an id, the newest draft. Null when there is no such draft.
 */
export function getScheduleDraftForBot(
  origin: string,
  id?: number,
): {
  id: number
  month: string
  year: number
  link: string
  devotions: DraftScheduleRow[]
  issues: Pick<ScanIssue, 'severity' | 'message'>[]
} | null {
  const draft =
    id == null
      ? db.select().from(schema.scanDrafts).orderBy(desc(schema.scanDrafts.createdAt)).limit(1).get()
      : db.select().from(schema.scanDrafts).where(eq(schema.scanDrafts.id, id)).get()
  if (!draft) return null

  const rows = readRows(draft.data).toSorted((a, b) => a.number - b.number)
  const numbers = rows.map((r) => r.number).filter(Number.isFinite)
  const existing = new Set(
    numbers.length
      ? db
          .select({number: schema.devotions.number})
          .from(schema.devotions)
          .where(inArray(schema.devotions.number, numbers))
          .all()
          .map((r) => r.number)
      : [],
  )

  const devotions = rows.map((r): DraftScheduleRow => ({
    number: r.number,
    date: r.date,
    dayOfWeek: text(r.dayOfWeek),
    type: r.devotionType,
    subcode: text(r.subcode),
    speaker: text(r.guestSpeaker),
    guestNumber: r.guestNumber ?? null,
    revisitOf: r.referencedDevotions ?? [],
    reference: text(r.bibleReference) ?? text(r.generatedBibleReference),
    songName: text(r.songName),
    passage:
      r.generatedPassageId || r.generatedTitle || r.generatedTalkingPoints
        ? {
            id: r.generatedPassageId ?? null,
            title: text(r.generatedTitle),
            talkingPoints: text(r.generatedTalkingPoints),
            recorded: r.generatedRecorded ?? false,
          }
        : null,
    reusesDevotion: r.reusedFromNumber ?? null,
    notes: text(r.notes),
    flagged: r.flagged ?? false,
    alreadyImported: existing.has(r.number),
  }))

  const issues = validateParsedDevotions(
    rows.map((r) => ({
      date: r.date,
      number: r.number,
      devotionType: r.devotionType,
      dayOfWeek: r.dayOfWeek,
      guestSpeaker: r.guestSpeaker,
      songName: r.songName,
      referencedDevotions: r.referencedDevotions,
    })),
    {month: draft.month, year: draft.year},
  ).map(({severity, message}) => ({severity, message}))

  return {
    id: draft.id,
    month: draft.month,
    year: draft.year,
    link: `${origin}${scanDraftPath(draft.id)}`,
    devotions,
    issues,
  }
}
