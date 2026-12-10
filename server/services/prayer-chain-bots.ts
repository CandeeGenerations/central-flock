import {format} from 'date-fns'
import {and, asc, desc, eq, inArray, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {BATCH_DEFAULTS} from '../lib/constants.js'
import {badRequest, notFound} from '../lib/http-error.js'
import {isIsoDate} from './nursery-day.js'

// Prayer chains for Bots (plans/central-flock-mcp.md decisions 21, 26, 27 and 29). A Bot starts and
// edits **Drafts** addressed to the Prayer Request group with the Prayer Request template, and lists
// the ones waiting. It never sends, never schedules a message, never deletes a Draft, and never
// touches a Draft for any other group or person. Tyler opens the link, reviews it and presses Send.

export const PRAYER_GROUP_KEY = 'prayerRequest.groupId'
export const PRAYER_TEMPLATE_KEY = 'prayerRequest.templateId'

const DEFAULT_DATE_FORMAT = 'MMMM d, yyyy'
const SEND_AT_RE = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d$/

export interface Blank {
  name: string
  type: 'text' | 'date'
}

export interface PrayerChainSetup {
  group: {id: number; name: string; members: number}
  template: {id: number; name: string; wording: string; blanks: Blank[]}
}

export interface BotPrayerDraft {
  id: number
  name: string | null
  /** The message with its blanks and global variables filled; `{{firstName}}` etc. stay per person. */
  text: string
  /** The template's blanks as filled so far (dates as YYYY-MM-DD). */
  blanks: Record<string, string>
  /** Blanks still empty: Tyler fills them before sending. */
  unfilled: string[]
  /** Suggested send time, Eastern (YYYY-MM-DDTHH:mm). Never sends on its own. */
  sendAt: string | null
  /** The Bot that last started or edited it; null when Tyler did. */
  from: string | null
  updatedAt: string
  link: string
}

interface TemplateState {
  templateId: number
  customVarValues: Record<string, string>
  dateValues: Record<string, string>
  dateFormats: Record<string, string>
}

export const draftPath = (id: number) => `/messages/compose?draftId=${id}`

function settingId(key: string): number | null {
  const value = db.select().from(schema.settings).where(eq(schema.settings.key, key)).get()?.value
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

function parseBlanks(customVariables: string | null): Blank[] {
  if (!customVariables) return []
  try {
    const parsed = JSON.parse(customVariables) as Blank[]
    return Array.isArray(parsed) ? parsed.filter((b) => b?.name && (b.type === 'text' || b.type === 'date')) : []
  } catch {
    return []
  }
}

function loadTemplate(id: number) {
  const row = db.select().from(schema.templates).where(eq(schema.templates.id, id)).get()
  return row ? {id: row.id, name: row.name, wording: row.content, blanks: parseBlanks(row.customVariables)} : null
}

/** The Prayer Request group and template from Settings; a 400 when either is unset or gone. */
export function prayerChainSetup(): PrayerChainSetup {
  const groupId = settingId(PRAYER_GROUP_KEY)
  const templateId = settingId(PRAYER_TEMPLATE_KEY)
  const group = groupId ? db.select().from(schema.groups).where(eq(schema.groups.id, groupId)).get() : undefined
  const template = templateId ? loadTemplate(templateId) : null
  if (!group || !template) {
    throw badRequest(
      'Prayer Request is not set up in Central Flock: choose its group and template under Settings → Prayer Request.',
    )
  }
  const members = db
    .select({n: sql<number>`count(*)`})
    .from(schema.peopleGroups)
    .where(eq(schema.peopleGroups.groupId, group.id))
    .get()!.n
  return {group: {id: group.id, name: group.name, members}, template}
}

function parseState(raw: string | null): TemplateState | null {
  if (!raw) return null
  try {
    const ts = JSON.parse(raw) as Partial<TemplateState>
    if (!ts.templateId) return null
    return {
      templateId: ts.templateId,
      customVarValues: ts.customVarValues ?? {},
      dateValues: ts.dateValues ?? {},
      dateFormats: ts.dateFormats ?? {},
    }
  } catch {
    return null
  }
}

function globals(): Record<string, string> {
  return Object.fromEntries(
    db
      .select()
      .from(schema.globalVariables)
      .all()
      .map((g) => [g.name, g.value]),
  )
}

/** Fills named variables, leaving any it has no value for (and the per-person ones) as written. */
function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (whole, name: string) => (Object.hasOwn(values, name) ? values[name] : whole))
}

function toBotDraft(
  origin: string,
  draft: typeof schema.drafts.$inferSelect,
  blanksOf: (templateId: number) => Blank[],
  globalValues: Record<string, string>,
): BotPrayerDraft {
  const state = parseState(draft.templateState)
  const blanks: Record<string, string> = {}
  const values: Record<string, string> = {...globalValues}
  const unfilled: string[] = []
  for (const blank of state ? blanksOf(state.templateId) : []) {
    if (blank.type === 'date') {
      const iso = state!.dateValues[blank.name]
      if (iso) {
        const date = new Date(iso)
        blanks[blank.name] = iso.slice(0, 10)
        values[blank.name] = format(date, state!.dateFormats[blank.name] || DEFAULT_DATE_FORMAT)
      } else unfilled.push(blank.name)
    } else {
      const value = state!.customVarValues[blank.name]
      if (value) {
        blanks[blank.name] = value
        values[blank.name] = value
      } else unfilled.push(blank.name)
    }
  }
  return {
    id: draft.id,
    name: draft.name,
    text: fill(draft.content, values),
    blanks,
    unfilled,
    sendAt: draft.scheduledAt,
    from: draft.botName,
    updatedAt: draft.updatedAt,
    link: `${origin}${draftPath(draft.id)}`,
  }
}

/** Ids of the Drafts addressed to exactly the Prayer Request group, and to no one else. */
function prayerDraftIds(groupId: number): number[] {
  const rows = db
    .select({draftId: schema.draftGroups.draftId, groups: sql<number>`count(*)`})
    .from(schema.draftGroups)
    .groupBy(schema.draftGroups.draftId)
    .having(sql`max(${schema.draftGroups.groupId} = ${groupId}) = 1`)
    .all()
  return rows.filter((r) => r.groups === 1).map((r) => r.draftId)
}

function isPrayerDraft(draft: typeof schema.drafts.$inferSelect, groupId: number): boolean {
  return draft.recipientMode === 'group' && !draft.selectedIndividualIds && prayerDraftIds(groupId).includes(draft.id)
}

function blanksLookup(): (templateId: number) => Blank[] {
  const cache = new Map<number, Blank[]>()
  return (templateId) => {
    if (!cache.has(templateId)) cache.set(templateId, loadTemplate(templateId)?.blanks ?? [])
    return cache.get(templateId)!
  }
}

/** The waiting prayer chain Drafts, soonest suggested send time first, then most recently edited. */
export function listPrayerChainDrafts(origin: string): {setup: PrayerChainSetup; drafts: BotPrayerDraft[]} {
  const setup = prayerChainSetup()
  const ids = prayerDraftIds(setup.group.id)
  const rows = ids.length
    ? db
        .select()
        .from(schema.drafts)
        .where(and(inArray(schema.drafts.id, ids), eq(schema.drafts.recipientMode, 'group')))
        .orderBy(
          sql`CASE WHEN ${schema.drafts.scheduledAt} IS NULL THEN 1 ELSE 0 END`,
          asc(schema.drafts.scheduledAt),
          desc(schema.drafts.updatedAt),
        )
        .all()
        .filter((d) => !d.selectedIndividualIds)
    : []
  const blanksOf = blanksLookup()
  const globalValues = globals()
  return {setup, drafts: rows.map((d) => toBotDraft(origin, d, blanksOf, globalValues))}
}

export interface PrayerDraftInput {
  name?: string | null
  /** Values for the template's blanks by name; dates as YYYY-MM-DD. */
  blanks?: Record<string, string>
  /** The whole message, only for a template with no blanks. */
  text?: string
  /** Suggested send time, Eastern (YYYY-MM-DDTHH:mm); null clears it. */
  sendAt?: string | null
}

function checkSendAt(sendAt: string | null | undefined) {
  if (sendAt == null) return
  const match = SEND_AT_RE.exec(sendAt)
  if (!match || !isIsoDate(match[1])) throw badRequest('sendAt must be YYYY-MM-DDTHH:mm, Eastern time')
}

/** Folds `blanks` into a template state, checking each name and date against the template. */
function applyBlanks(state: TemplateState, template: {blanks: Blank[]}, blanks: Record<string, string>) {
  const byName = new Map(template.blanks.map((b) => [b.name, b]))
  const unknown = Object.keys(blanks).filter((name) => !byName.has(name))
  if (unknown.length) {
    throw badRequest(
      `The template has no blank named ${unknown.join(', ')}. Its blanks: ${
        template.blanks.map((b) => `${b.name} (${b.type})`).join(', ') || 'none'
      }.`,
    )
  }
  for (const [name, raw] of Object.entries(blanks)) {
    const value = raw.trim()
    if (byName.get(name)!.type === 'date') {
      if (!value) {
        delete state.dateValues[name]
        continue
      }
      if (!isIsoDate(value)) throw badRequest(`${name} is a date: use YYYY-MM-DD`)
      // Noon UTC keeps the day the same in every US time zone, here and in compose.
      state.dateValues[name] = `${value}T12:00:00.000Z`
      state.dateFormats[name] ||= DEFAULT_DATE_FORMAT
    } else if (value) state.customVarValues[name] = value
    else delete state.customVarValues[name]
  }
}

/**
 * Starts a Draft to the Prayer Request group with the Prayer Request template, saved the way compose
 * saves one so the link opens like a Prayer Request started by hand. The template's wording is never
 * rewritten: the Bot fills its blanks, or, only when it has none, writes the message itself.
 */
export function createPrayerChainDraft(origin: string, botName: string, input: PrayerDraftInput): BotPrayerDraft {
  const {group, template} = prayerChainSetup()
  checkSendAt(input.sendAt)
  const state: TemplateState = {templateId: template.id, customVarValues: {}, dateValues: {}, dateFormats: {}}
  for (const blank of template.blanks) if (blank.type === 'date') state.dateFormats[blank.name] = DEFAULT_DATE_FORMAT
  let content = template.wording
  if (template.blanks.length) {
    if (input.text != null) {
      throw badRequest(
        `The Prayer Chain template's wording is fixed; fill its blanks instead: ${template.blanks.map((b) => b.name).join(', ')}.`,
      )
    }
    applyBlanks(state, template, input.blanks ?? {})
  } else {
    if (input.blanks && Object.keys(input.blanks).length) applyBlanks(state, template, input.blanks)
    if (!input.text?.trim())
      throw badRequest('The Prayer Chain template has no blanks: give the whole message as text.')
    content = input.text.trim()
  }

  const draft = db.transaction((tx) => {
    const row = tx
      .insert(schema.drafts)
      .values({
        name: input.name?.trim() || null,
        content,
        recipientMode: 'group',
        batchSize: BATCH_DEFAULTS.batchSize,
        batchDelayMs: BATCH_DEFAULTS.batchDelayMs,
        scheduledAt: input.sendAt ?? null,
        templateState: JSON.stringify(state),
        botName,
      })
      .returning()
      .get()
    tx.insert(schema.draftGroups).values({draftId: row.id, groupId: group.id}).run()
    return row
  })
  return toBotDraft(origin, draft, blanksLookup(), globals())
}

/**
 * Edits a waiting prayer chain Draft: fills or changes blanks, renames it, or moves its suggested
 * send time. `text` replaces the message only when its template has no blanks (or it has none).
 * Leaves its group, recipients and template alone. Answers the Draft before and after.
 */
export function updatePrayerChainDraft(
  origin: string,
  botName: string,
  id: number,
  input: PrayerDraftInput,
): {before: BotPrayerDraft; draft: BotPrayerDraft} {
  const {group} = prayerChainSetup()
  const existing = db.select().from(schema.drafts).where(eq(schema.drafts.id, id)).get()
  if (!existing || !isPrayerDraft(existing, group.id)) throw notFound(`No waiting prayer chain Draft ${id}`)
  checkSendAt(input.sendAt)

  const blanksOf = blanksLookup()
  const globalValues = globals()
  const before = toBotDraft(origin, existing, blanksOf, globalValues)
  const state = parseState(existing.templateState)
  const template = state ? loadTemplate(state.templateId) : null
  const hasBlanks = !!template?.blanks.length

  let content = existing.content
  if (input.blanks && Object.keys(input.blanks).length) {
    if (!state || !template) throw badRequest('This Draft has no template, so no blanks: change its text instead.')
    applyBlanks(state, template, input.blanks)
  }
  if (input.text != null) {
    if (hasBlanks) {
      throw badRequest(
        `This Draft's template wording is fixed; fill its blanks instead: ${template!.blanks.map((b) => b.name).join(', ')}.`,
      )
    }
    if (!input.text.trim()) throw badRequest('text cannot be empty')
    content = input.text.trim()
  }

  const row = db
    .update(schema.drafts)
    .set({
      name: input.name === undefined ? existing.name : input.name?.trim() || null,
      content,
      scheduledAt: input.sendAt === undefined ? existing.scheduledAt : input.sendAt,
      templateState: state ? JSON.stringify(state) : existing.templateState,
      botName,
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.drafts.id, id))
    .returning()
    .get()
  return {before, draft: toBotDraft(origin, row, blanksOf, globalValues)}
}
