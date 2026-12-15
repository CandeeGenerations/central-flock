import {and, asc, desc, eq, inArray, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {parseReference, referenceKeys} from '../lib/bible-reference.js'
import {HttpError} from '../lib/http-error.js'
import {type GeneratedPassage, generateDevotionPassage} from './devotion-generation.js'
import {type PassageWarning, checkPassageRepeats, parseWarnings} from './passage-bots.js'

// The passage pool: AI-generated devotion passages waiting to be assigned to a devotion. Served by
// the server functions in src/lib/server-fns/devotions.functions.ts. Generation is a Claude call
// through createMessage, so it refuses in a sandbox with a SandboxBlockedError.
//
// Generated Passages follow the same repeat rules as the ones Grok adds (plans/central-flock-mcp.md
// decision 14): each is checked against the whole history, earlier ones in the same run included,
// and talking points like an earlier use's get a warning kept on the Passage.

type PassageRow = typeof schema.generatedPassages.$inferSelect

/** Saves one generated Passage after its repeat check, so the next one in a run is checked against it. */
async function saveGenerated(p: GeneratedPassage): Promise<PassageRow> {
  const {reference, warnings} = await checkPassageRepeats(p.bibleReference, p.talkingPoints)
  return db
    .insert(schema.generatedPassages)
    .values({
      title: p.title,
      bibleReference: reference,
      talkingPoints: p.talkingPoints,
      notes: p.notes,
      source: 'claude',
      warnings: JSON.stringify(warnings),
    })
    .returning()
    .get()
}

/** POST /api/devotions/generate-passage: one passage on demand, not saved, with any repeat warnings. */
export async function generateOnePassage(): Promise<GeneratedPassage & {warnings: PassageWarning[]}> {
  const [passage] = await generateDevotionPassage(1)
  const {reference, warnings} = await checkPassageRepeats(passage.bibleReference, passage.talkingPoints)
  return {...passage, bibleReference: reference, warnings}
}

/** POST /api/devotions/pool/generate: generate 1–20 passages, optionally on a topic, into the pool. */
export async function generatePoolPassages(body: {count?: unknown; topic?: unknown}) {
  const count = Math.min(Math.max(Number(body.count) || 1, 1), 20)
  const topic = typeof body.topic === 'string' ? body.topic.trim() : undefined
  const generated = await generateDevotionPassage(count, undefined, topic)

  const passages: (GeneratedPassage & {warnings: PassageWarning[]})[] = []
  for (const p of generated) {
    const row = await saveGenerated(p)
    passages.push({...p, bibleReference: row.bibleReference, warnings: parseWarnings(row.warnings)})
  }

  return {generated: passages.length, similar: passages.filter((p) => p.warnings.length).length, passages}
}

/**
 * GET /api/devotions/pool: newest first, optionally only used (`'true'`) or available (`'false'`),
 * each with how many devotions used its scripture and the devotion it's assigned to.
 */
export function listPoolPassages(query: {used?: unknown; limit?: unknown}) {
  const usedFilter = query.used
  const limit = Number(query.limit) || 100

  let poolQuery = db
    .select()
    .from(schema.generatedPassages)
    .orderBy(desc(schema.generatedPassages.createdAt))
    .limit(limit)

  if (usedFilter === 'true') {
    poolQuery = poolQuery.where(eq(schema.generatedPassages.used, true)) as typeof poolQuery
  } else if (usedFilter === 'false') {
    poolQuery = poolQuery.where(eq(schema.generatedPassages.used, false)) as typeof poolQuery
  }

  const rows = poolQuery.all()

  // Enrich with scripture usage counts
  const uniqueRefs = [...new Set(rows.map((r) => r.bibleReference).filter(Boolean))]
  const usageCounts = new Map<string, number>()

  if (uniqueRefs.length > 0) {
    const allDevotions = db
      .select({bibleReference: schema.devotions.bibleReference})
      .from(schema.devotions)
      .where(
        and(sql`${schema.devotions.bibleReference} IS NOT NULL`, sql`${schema.devotions.devotionType} != 'revisit'`),
      )
      .all()

    for (const ref of uniqueRefs) {
      const refKeys = new Set(parseReference(ref).flatMap((r) => referenceKeys(r)))
      let count = 0
      for (const d of allDevotions) {
        if (!d.bibleReference) continue
        const dKeys = parseReference(d.bibleReference).flatMap((r) => referenceKeys(r))
        if (dKeys.some((k) => refKeys.has(k))) count++
      }
      usageCounts.set(ref, count)
    }
  }

  // Enrich with the assigned devotion (number + title) for quick reference.
  const devotionIds = [...new Set(rows.map((r) => r.devotionId).filter((id): id is number => id != null))]
  const devotionById = new Map<number, {id: number; number: number; title: string | null}>()
  if (devotionIds.length > 0) {
    const devs = db
      .select({id: schema.devotions.id, number: schema.devotions.number, title: schema.devotions.title})
      .from(schema.devotions)
      .where(inArray(schema.devotions.id, devotionIds))
      .all()
    for (const d of devs) devotionById.set(d.id, d)
  }

  return rows.map((r) => ({
    ...r,
    warnings: parseWarnings(r.warnings),
    scriptureUsageCount: usageCounts.get(r.bibleReference) ?? 0,
    assignedDevotion: r.devotionId != null ? (devotionById.get(r.devotionId) ?? null) : null,
  }))
}

/**
 * POST /api/devotions/pool/assign: put a pool passage on a devotion (title, reference, talking
 * points, subcode, its notes appended), unlinking any passage the devotion had.
 */
export function assignPoolPassage(passageId: number, devotionId: number) {
  const passage = db.select().from(schema.generatedPassages).where(eq(schema.generatedPassages.id, passageId)).get()
  if (!passage) throw new HttpError(404, 'Passage not found')

  // Unlink any existing passage for this devotion
  db.update(schema.generatedPassages)
    .set({used: false, devotionId: null, usedAt: null})
    .where(
      and(eq(schema.generatedPassages.devotionId, devotionId), sql`${schema.generatedPassages.id} != ${passageId}`),
    )
    .run()

  // Append passage notes (e.g. topic) into the devotion's notes
  let mergedNotes: string | undefined
  if (passage.notes && passage.notes.trim()) {
    const existing = db
      .select({notes: schema.devotions.notes})
      .from(schema.devotions)
      .where(eq(schema.devotions.id, devotionId))
      .get()
    const prior = existing?.notes?.trim()
    mergedNotes = prior ? `${prior}\n${passage.notes.trim()}` : passage.notes.trim()
  }

  // Update devotion with passage content
  db.update(schema.devotions)
    .set({
      title: passage.title,
      bibleReference: passage.bibleReference,
      talkingPoints: passage.talkingPoints,
      ...(passage.subcode ? {subcode: passage.subcode} : {}),
      ...(mergedNotes !== undefined ? {notes: mergedNotes} : {}),
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.devotions.id, devotionId))
    .run()

  // Mark passage as used
  db.update(schema.generatedPassages)
    .set({
      used: true,
      devotionId,
      usedAt: sql`datetime('now')`,
    })
    .where(eq(schema.generatedPassages.id, passageId))
    .run()

  const updatedPassage = db
    .select()
    .from(schema.generatedPassages)
    .where(eq(schema.generatedPassages.id, passageId))
    .get()

  const updatedDevotion = db.select().from(schema.devotions).where(eq(schema.devotions.id, devotionId)).get()

  // The devotion is missing only if devotionId named none; the client reads both as present, as before.
  return {passage: updatedPassage!, devotion: updatedDevotion!}
}

/**
 * POST /api/devotions/pool/pull-for-scan: 1–30 available passages for a scan's Tyler devotions,
 * recorded ones first; any shortfall is generated (a Claude call) and saved to the pool.
 */
export async function pullPassagesForScan(body: {count?: unknown}) {
  const count = Math.min(Math.max(Number(body.count) || 1, 1), 30)

  // Pull available passages from pool, preferring recorded ones first. A Passage with a warning
  // (talking points like an earlier use's) is skipped: it is only ever used by choosing it.
  const available = db
    .select()
    .from(schema.generatedPassages)
    .where(and(eq(schema.generatedPassages.used, false), eq(schema.generatedPassages.warnings, '[]')))
    .orderBy(desc(schema.generatedPassages.recorded), asc(schema.generatedPassages.createdAt))
    .limit(count)
    .all()

  const summary = (p: PassageRow) => ({
    id: p.id,
    title: p.title,
    bibleReference: p.bibleReference,
    talkingPoints: p.talkingPoints,
    subcode: p.subcode,
    recorded: p.recorded,
  })
  const fromPool = available.map(summary)

  // If not enough in pool, generate the remainder. A generated Passage with a warning stays in the
  // pool for choosing by hand, like any other, and one more round tries to fill its place.
  const generated: typeof fromPool = []
  let similar = 0
  for (let round = 0; round < 2 && fromPool.length + generated.length < count; round++) {
    const newPassages = await generateDevotionPassage(count - fromPool.length - generated.length)
    for (const p of newPassages) {
      const inserted = await saveGenerated(p)
      if (inserted.warnings === '[]') generated.push(summary(inserted))
      else similar++
    }
  }

  const passages = [...fromPool, ...generated]
  return {passages, fromPool: fromPool.length, generated: generated.length, similar}
}

/** PUT /api/devotions/pool/:id: only the fields present change; an empty subcode clears it. */
export function updatePoolPassage(
  id: number,
  body: {
    title?: unknown
    bibleReference?: unknown
    talkingPoints?: unknown
    subcode?: unknown
    notes?: unknown
    recorded?: unknown
  },
): PassageRow {
  const passage = db.select().from(schema.generatedPassages).where(eq(schema.generatedPassages.id, id)).get()
  if (!passage) throw new HttpError(404, 'Passage not found')

  const b = body as Partial<
    Record<'title' | 'bibleReference' | 'talkingPoints' | 'subcode' | 'notes', string | null>
  > & {
    recorded?: boolean | null
  }
  const bibleReference = b.bibleReference ?? passage.bibleReference
  const talkingPoints = b.talkingPoints ?? passage.talkingPoints
  // A warning is about the points as a Bot added them: once you rewrite the points or change the
  // verse, it no longer applies, and scan auto-fill can use the Passage again.
  const rewritten = bibleReference !== passage.bibleReference || talkingPoints !== passage.talkingPoints
  return db
    .update(schema.generatedPassages)
    .set({
      title: b.title ?? passage.title,
      bibleReference,
      talkingPoints,
      ...(rewritten ? {warnings: '[]'} : {}),
      subcode: b.subcode !== undefined ? b.subcode || null : passage.subcode,
      notes: b.notes !== undefined ? b.notes?.trim() || null : passage.notes,
      recorded: b.recorded ?? passage.recorded,
    })
    .where(eq(schema.generatedPassages.id, passage.id))
    .returning()
    .get()
}

/** DELETE /api/devotions/pool/unused: clear every available, not-yet-recorded passage. */
export function clearUnusedPoolPassages(): {deleted: number} {
  const result = db
    .delete(schema.generatedPassages)
    .where(and(eq(schema.generatedPassages.used, false), eq(schema.generatedPassages.recorded, false)))
    .run()
  return {deleted: result.changes}
}

/** DELETE /api/devotions/pool/:id: an unused passage only. */
export function deletePoolPassage(id: number): {success: true} {
  const passage = db.select().from(schema.generatedPassages).where(eq(schema.generatedPassages.id, id)).get()
  if (!passage) throw new HttpError(404, 'Passage not found')
  if (passage.used) throw new HttpError(409, 'Cannot delete a used passage')

  db.delete(schema.generatedPassages).where(eq(schema.generatedPassages.id, passage.id)).run()
  return {success: true}
}
