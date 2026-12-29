import {eq} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {AI_MODELS, effortConfig} from '../lib/ai-models.js'
import {createMessage, hasAnthropicKey} from '../lib/anthropic-client.js'
import {isPlannedDate, plannedDateFromNotes} from '../lib/planned-date.js'
import {type ReferenceCheck, checkScriptureReferences} from './scripture-history.js'

// A Bot adds Passages to the Passage Pool (plans/central-flock-mcp.md decisions 7–11). The add call
// is the final, agreed version from the Bot's conversation, so there is no review step: a Passage is
// pickable as soon as it's added. Only what is broken is refused (a reference that doesn't parse or
// isn't in the AKJV, no title, not 3–4 talking points); the rest of the batch still goes in. A reused
// verse is fine. When the verse overlaps an earlier use, the new talking points are compared with
// that use's: similar points add a warning, kept on the Passage, so scan auto-fill skips it and it is
// only ever used by choosing it.

export const MAX_PASSAGES_PER_CALL = 10

export interface PassageInput {
  reference: string
  title: string
  talkingPoints: string[]
  notes?: string | null
  /** YYYY-MM-DD: the day it was written for. Without one, a "Planned for …" line in the notes counts. */
  plannedDate?: string | null
  /** The code that ties it to a series, e.g. "24" or "G-16"; it goes on the devotion it is given to. */
  subcode?: string | null
}

/** An earlier use whose talking points the new ones repeat. */
export interface PassageWarning {
  kind: 'similar-points'
  /** "Devotion #1234 (2025-03-09)" or "Pool Passage #56". */
  earlier: string
  earlierTitle: string | null
  earlierPoints: string
  sharedVerses: string
  /** One line on why they are alike. */
  reason: string
  /** Which check decided: Claude, or the word-overlap fallback (sandbox, or Claude unreachable). */
  method: 'claude' | 'word-overlap'
}

export type PassageResult =
  | {
      ok: true
      id: number
      reference: string
      title: string
      plannedDate: string | null
      subcode: string | null
      warnings: PassageWarning[]
      link: string
    }
  | {ok: false; reference: string; title: string; problem: string}

export const passagePath = (id: number) => `/devotions/passages/${id}`

/** Problems that keep a Passage out, or null. */
function brokenBecause(input: PassageInput): string | null {
  if (!input.title?.trim()) return 'It has no title.'
  const points = input.talkingPoints.map((p) => p.trim()).filter(Boolean)
  if (points.length < 3 || points.length > 4) return `It needs 3 or 4 talking points, not ${points.length}.`
  if (input.plannedDate && !isPlannedDate(input.plannedDate)) return 'Its planned date is not a YYYY-MM-DD day.'
  if ((input.subcode?.trim().length ?? 0) > MAX_SUBCODE_LENGTH)
    return `Its subcode is longer than ${MAX_SUBCODE_LENGTH} characters.`
  return null
}

// ── Similar talking points ───────────────────────────────────────────────────

interface Earlier {
  label: string
  title: string | null
  points: string
  sharedVerses: string
}

type Verdict = {similar: boolean; reason: string}

const STOP_WORDS = new Set(
  (
    'a an and are as at be but by for from has have he her his how in into is it its of on or our ' +
    'so that the their them they this to was we what when who will with you your god lord us not all ' +
    'can do does let more than then there these those through up down out about'
  ).split(' '),
)

/** Key words: lower case, three letters or more, common words dropped, a trailing "s" trimmed. */
export function keyWords(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[a-z']+/g) ?? [])
      .map((w) => w.replace(/'s$|'/g, ''))
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
      .map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)),
  )
}

/** The fallback: similar when at least half of the smaller set of key words is shared. */
export function wordOverlapVerdict(points: string, earlier: string): Verdict {
  const a = keyWords(points)
  const b = keyWords(earlier)
  const shared = [...a].filter((w) => b.has(w))
  const smaller = Math.min(a.size, b.size)
  const similar = smaller > 0 && shared.length / smaller >= 0.5
  return {
    similar,
    reason: similar
      ? `They share key words: ${shared.slice(0, 8).join(', ')}.`
      : `Few key words in common (${shared.length} of ${smaller}).`,
  }
}

const SIMILARITY_SYSTEM = `You compare talking points for short church devotions.
You get NEW talking points and numbered EARLIER sets of talking points on overlapping Bible verses.
Reusing a verse is fine. Decide for each earlier set whether the new points make substantially the
same points (similar) or say something different about the verse (different), by meaning, not wording.
Reply with one line per earlier set and nothing else, in this form:
<verdict n="1" similar="yes|no">one short sentence on why</verdict>`

/** Claude's verdict on each earlier set, or null if the call failed or the reply can't be read. */
export async function claudeVerdicts(points: string, earlier: Earlier[]): Promise<Verdict[] | null> {
  try {
    const model = AI_MODELS.haiku
    const response = await createMessage('passage-similarity', {
      model,
      max_tokens: 1024,
      ...effortConfig(model, 'low'),
      system: SIMILARITY_SYSTEM,
      messages: [
        {
          role: 'user',
          content:
            `NEW:\n${points}\n\n` +
            earlier.map((e, i) => `EARLIER ${i + 1} (${e.sharedVerses}):\n${e.points}`).join('\n\n'),
        },
      ],
    })
    const text = response.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
    const verdicts = earlier.map((_, i) => {
      const m = text.match(new RegExp(`<verdict\\s+n="${i + 1}"\\s+similar="(yes|no)"\\s*>([\\s\\S]*?)</verdict>`, 'i'))
      return m ? {similar: m[1].toLowerCase() === 'yes', reason: m[2].trim()} : null
    })
    return verdicts.every((v): v is Verdict => v !== null) ? verdicts : null
  } catch (err) {
    console.warn('[passage-similarity] Claude check failed:', err instanceof Error ? err.message : err)
    return null
  }
}

async function similarityWarnings(points: string, earlier: Earlier[]): Promise<PassageWarning[]> {
  if (!earlier.length) return []
  const fromClaude = hasAnthropicKey() ? await claudeVerdicts(points, earlier) : null
  const method = fromClaude ? 'claude' : 'word-overlap'
  const verdicts = fromClaude ?? earlier.map((e) => wordOverlapVerdict(points, e.points))
  return earlier.flatMap((e, i) =>
    verdicts[i].similar
      ? [
          {
            kind: 'similar-points' as const,
            earlier: e.label,
            earlierTitle: e.title,
            earlierPoints: e.points,
            sharedVerses: e.sharedVerses,
            reason: verdicts[i].reason,
            method,
          },
        ]
      : [],
  )
}

// ── The repeat check, shared with the in-app generator ─────────────────────────

/**
 * The talking points against every earlier use whose verses overlap this check's reference
 * (revisits excluded): one warning per earlier use they repeat.
 */
async function warningsFor(check: Extract<ReferenceCheck, {ok: true}>, talkingPoints: string) {
  const earlier: Earlier[] = check.overlaps
    .filter((o) => o.talkingPoints?.trim())
    .map((o) => ({
      label: o.source === 'devotion' ? `Devotion #${o.number} (${o.date})` : `Pool Passage #${o.passageId}`,
      title: o.title,
      points: o.talkingPoints!,
      sharedVerses: o.sharedVerses,
    }))
  return similarityWarnings(talkingPoints, earlier)
}

/**
 * The same repeat rules the add tool uses (plans/central-flock-mcp.md decisions 7, 9 and 14), for
 * a Passage from anywhere: the reference in canonical form, and a warning for each earlier use whose
 * talking points the new ones repeat. A reference that can't be read keeps its own form and gets
 * no warnings, since there is nothing to compare it with.
 */
export async function checkPassageRepeats(
  reference: string,
  talkingPoints: string,
): Promise<{reference: string; warnings: PassageWarning[]}> {
  const [check] = checkScriptureReferences([reference]).checks
  if (!check.ok) return {reference, warnings: []}
  return {reference: check.canonical, warnings: await warningsFor(check, talkingPoints)}
}

// ── Adding ───────────────────────────────────────────────────────────────────

/** Adds up to 10 Passages, in order; each is checked against the history, earlier ones in the batch included. */
export async function addPassagesForBot(origin: string, inputs: PassageInput[]): Promise<{results: PassageResult[]}> {
  const results: PassageResult[] = []
  for (const input of inputs.slice(0, MAX_PASSAGES_PER_CALL)) {
    const title = input.title?.trim() ?? ''
    const problem = brokenBecause(input)
    const [check] = checkScriptureReferences([input.reference]).checks
    if (problem || !check.ok) {
      results.push({ok: false, reference: input.reference, title, problem: problem ?? (check.ok ? '' : check.problem)})
      continue
    }
    const talkingPoints = input.talkingPoints
      .map((p) => p.trim().replace(/^[-•*]\s*/, ''))
      .filter(Boolean)
      .map((p) => `- ${p}`)
      .join('\n')
    const warnings = await warningsFor(check, talkingPoints)
    const plannedDate = input.plannedDate || plannedDateFromNotes(input.notes)
    const subcode = input.subcode?.trim() || null
    const row = db
      .insert(schema.generatedPassages)
      .values({
        title,
        bibleReference: check.canonical,
        talkingPoints,
        notes: input.notes?.trim() || null,
        plannedDate,
        subcode,
        source: 'grok',
        warnings: JSON.stringify(warnings),
      })
      .returning({id: schema.generatedPassages.id})
      .get()
    results.push({
      ok: true,
      id: row.id,
      reference: check.canonical,
      title,
      plannedDate,
      subcode,
      warnings,
      link: `${origin}${passagePath(row.id)}`,
    })
  }
  return {results}
}

// ── Planning ─────────────────────────────────────────────────────────────────

export type PlannedDateResult =
  {ok: true; id: number; title: string; plannedDate: string | null} | {ok: false; id: number; problem: string}

/** Sets or clears the planned date of Passages still in the pool, in order. */
export function setPlannedDatesForBot(inputs: {passageId: number; plannedDate: string | null}[]): {
  results: PlannedDateResult[]
} {
  const results: PlannedDateResult[] = []
  for (const {passageId, plannedDate} of inputs.slice(0, MAX_PASSAGES_PER_CALL)) {
    const row = db.select().from(schema.generatedPassages).where(eq(schema.generatedPassages.id, passageId)).get()
    if (!row) {
      results.push({ok: false, id: passageId, problem: 'There is no Passage with this id.'})
      continue
    }
    if (row.used || row.devotionId) {
      results.push({ok: false, id: passageId, problem: 'It has already been given to a devotion.'})
      continue
    }
    if (plannedDate && !isPlannedDate(plannedDate)) {
      results.push({ok: false, id: passageId, problem: 'The planned date is not a YYYY-MM-DD day.'})
      continue
    }
    // '' clears it for good, so a "Planned for …" line in the notes no longer counts either.
    db.update(schema.generatedPassages)
      .set({plannedDate: plannedDate || ''})
      .where(eq(schema.generatedPassages.id, passageId))
      .run()
    results.push({ok: true, id: passageId, title: row.title, plannedDate: plannedDate || null})
  }
  return {results}
}

// ── Subcodes ─────────────────────────────────────────────────────────────────

export const MAX_SUBCODE_LENGTH = 40

export type SubcodeResult =
  {ok: true; id: number; title: string; subcode: string | null} | {ok: false; id: number; problem: string}

/** Sets or clears the subcode of Passages still in the pool, in order. */
export function setSubcodesForBot(inputs: {passageId: number; subcode: string | null}[]): {results: SubcodeResult[]} {
  const results: SubcodeResult[] = []
  for (const {passageId, subcode: raw} of inputs.slice(0, MAX_PASSAGES_PER_CALL)) {
    const row = db.select().from(schema.generatedPassages).where(eq(schema.generatedPassages.id, passageId)).get()
    if (!row) {
      results.push({ok: false, id: passageId, problem: 'There is no Passage with this id.'})
      continue
    }
    if (row.used || row.devotionId) {
      results.push({ok: false, id: passageId, problem: 'It has already been given to a devotion.'})
      continue
    }
    const subcode = raw?.trim() || null
    if (subcode && subcode.length > MAX_SUBCODE_LENGTH) {
      results.push({ok: false, id: passageId, problem: `A subcode is at most ${MAX_SUBCODE_LENGTH} characters.`})
      continue
    }
    db.update(schema.generatedPassages).set({subcode}).where(eq(schema.generatedPassages.id, passageId)).run()
    results.push({ok: true, id: passageId, title: row.title, subcode})
  }
  return {results}
}

/** A Passage's stored warnings; anything unreadable counts as none. */
export function parseWarnings(raw: string | null | undefined): PassageWarning[] {
  try {
    const parsed = JSON.parse(raw ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}
