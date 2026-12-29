import {and, asc, eq, gte, inArray, lte, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {parseChain} from './devotion-chain.js'
import {FIELD_LABELS, changedFields, describeTouched, recordDevotionChange} from './devotion-history.js'
import {checkScriptureReferences} from './scripture-history.js'

// A Bot reads and edits devotions (plans/central-flock-mcp.md decision 37). It changes only a
// devotion's subcode, Scripture, title, talking points and notes; its number, date, type, speaker and
// the production checkboxes stay Tyler's. Each devotion edited is one Change in Devotion History,
// worded with the Bot's name (byBot), so Tyler can undo it.

export const MAX_DEVOTIONS_PER_READ = 62
export const MAX_DEVOTIONS_PER_EDIT = 20
export const MAX_SUBCODE_LENGTH = 40

type DevotionRow = typeof schema.devotions.$inferSelect

export const devotionPath = (id: number) => `/devotions/${id}`

function forBot(origin: string, d: DevotionRow) {
  return {
    number: d.number,
    date: d.date,
    type: d.devotionType,
    subcode: d.subcode,
    speaker: d.guestSpeaker,
    guestNumber: d.guestNumber,
    revisitOf: parseChain(d.referencedDevotions),
    reference: d.bibleReference,
    songName: d.songName,
    title: d.title,
    talkingPoints: d.talkingPoints,
    notes: d.notes,
    link: `${origin}${devotionPath(d.id)}`,
  }
}

/** The get_devotions tool: devotions by number, or every one in a date range (at most 62). */
export function getDevotionsForBot(origin: string, query: {numbers?: number[]; from?: string; to?: string}) {
  const d = schema.devotions
  const conditions = []
  if (query.numbers?.length) conditions.push(inArray(d.number, query.numbers.slice(0, MAX_DEVOTIONS_PER_READ)))
  if (query.from) conditions.push(gte(d.date, query.from))
  if (query.to) conditions.push(lte(d.date, query.to))
  if (conditions.length === 0) return {devotions: [], note: 'Give numbers, or a from and to date.'}
  const rows = db
    .select()
    .from(d)
    .where(and(...conditions))
    .orderBy(asc(d.number))
    .limit(MAX_DEVOTIONS_PER_READ + 1)
    .all()
  const found = rows.slice(0, MAX_DEVOTIONS_PER_READ).map((r) => forBot(origin, r))
  const missing = query.numbers?.filter((n) => !rows.some((r) => r.number === n)) ?? []
  return {
    devotions: found,
    ...(missing.length ? {notFound: missing} : {}),
    ...(rows.length > MAX_DEVOTIONS_PER_READ
      ? {note: `Only the first ${MAX_DEVOTIONS_PER_READ}; narrow the dates.`}
      : {}),
  }
}

export interface DevotionEdit {
  number: number
  /** null or "" clears it. Leave a field out to keep it. */
  subcode?: string | null
  reference?: string | null
  title?: string | null
  /** One point per entry; [] or null clears them. */
  talkingPoints?: string[] | null
  notes?: string | null
}

export type DevotionEditResult =
  {ok: true; id: number; number: number; changed: string[]; link: string} | {ok: false; number: number; problem: string}

const clean = (value: string | null | undefined) => (value == null ? null : value.trim() || null)

/** Edits each devotion in order, each as its own History Change; a refused one leaves the rest. */
export function editDevotionsForBot(origin: string, edits: DevotionEdit[]): {results: DevotionEditResult[]} {
  const results: DevotionEditResult[] = []
  for (const edit of edits.slice(0, MAX_DEVOTIONS_PER_EDIT)) {
    const row = db.select().from(schema.devotions).where(eq(schema.devotions.number, edit.number)).get()
    if (!row) {
      results.push({ok: false, number: edit.number, problem: 'There is no devotion with this number.'})
      continue
    }
    const set: Partial<DevotionRow> = {}
    if (edit.subcode !== undefined) {
      const subcode = clean(edit.subcode)
      if (subcode && subcode.length > MAX_SUBCODE_LENGTH) {
        results.push({
          ok: false,
          number: edit.number,
          problem: `A subcode is at most ${MAX_SUBCODE_LENGTH} characters.`,
        })
        continue
      }
      set.subcode = subcode
    }
    if (edit.reference !== undefined) {
      const reference = clean(edit.reference)
      if (reference) {
        const [check] = checkScriptureReferences([reference]).checks
        if (!check.ok) {
          results.push({ok: false, number: edit.number, problem: check.problem})
          continue
        }
        set.bibleReference = check.canonical
      } else set.bibleReference = null
    }
    if (edit.title !== undefined) set.title = clean(edit.title)
    if (edit.talkingPoints !== undefined) {
      const points = (edit.talkingPoints ?? []).map((p) => p.trim().replace(/^[-•*]\s*/, '')).filter(Boolean)
      set.talkingPoints = points.length ? points.map((p) => `- ${p}`).join('\n') : null
    }
    if (edit.notes !== undefined) set.notes = clean(edit.notes)

    let changed: string[] = []
    recordDevotionChange(
      (_, touched) => {
        changed = changedFields(touched[0].before!, touched[0].after!).map((f) => FIELD_LABELS[f])
        return describeTouched(touched)
      },
      {ids: [row.id]},
      () => {
        if (Object.keys(set).length)
          db.update(schema.devotions)
            .set({...set, updatedAt: sql`datetime('now')`})
            .where(eq(schema.devotions.id, row.id))
            .run()
      },
    )
    results.push({ok: true, id: row.id, number: row.number, changed, link: `${origin}${devotionPath(row.id)}`})
  }
  return {results}
}
