import {and, asc, eq, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'
import type {PageRequest} from '../lib/paged.js'
import {type RepeatRule, describeRule, guessRule, parseRule, sameRule} from '../lib/repeat-rules.js'
import {listHistory, recordChange, redo, restoreTo, undo} from './calendar-print-history.js'
import {getOrCreatePage, previewYearCopy, runYearCopy} from './calendar-print-year-copy.js'

// Calendar Print: the monthly pages, their Events, the Normal Schedule lines and Day Overrides, the
// History (docs/adr/0041) and Year Copy. The server functions
// (src/lib/server-fns/calendar-print.functions.ts) call these; each returns the response body or
// throws an HttpError with the route's status and message. Every write goes through recordChange().

type Body = Record<string, unknown>
type Query = Record<string, unknown>

type ItemInput = {
  id?: number
  type?: 'line' | 'spacer'
  text?: string
  bold?: boolean
  column?: number
  eligibleDays?: string | string[]
  hidden?: boolean
  sortOrder?: number
}

function normalizeEligibleDays(input: unknown): string {
  if (Array.isArray(input)) {
    return input
      .map((d) => String(d).trim().toLowerCase())
      .filter((d) => d === 'sun' || d === 'wed' || d === 'sat')
      .join(',')
  }
  if (typeof input === 'string') {
    return input
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter((d) => d === 'sun' || d === 'wed' || d === 'sat')
      .join(',')
  }
  return 'sun,wed,sat'
}

function readScheduleItems(pageId: number | null) {
  if (pageId != null) {
    const pageItems = db
      .select()
      .from(schema.normalScheduleItems)
      .where(and(eq(schema.normalScheduleItems.scopeType, 'page'), eq(schema.normalScheduleItems.scopeId, pageId)))
      .orderBy(asc(schema.normalScheduleItems.sortOrder), asc(schema.normalScheduleItems.id))
      .all()
    if (pageItems.length > 0) return pageItems
  }
  return db
    .select()
    .from(schema.normalScheduleItems)
    .where(eq(schema.normalScheduleItems.scopeType, 'default'))
    .orderBy(asc(schema.normalScheduleItems.sortOrder), asc(schema.normalScheduleItems.id))
    .all()
}

function listDayOverrides(pageId: number) {
  return db
    .select()
    .from(schema.calendarPrintDayOverrides)
    .where(eq(schema.calendarPrintDayOverrides.pageId, pageId))
    .all()
}

function upsertDayOverride(
  pageId: number,
  date: string,
  ids: number[],
  flags: {showNoKaya?: boolean; showNormalScheduleLabel?: boolean},
) {
  const existing = db
    .select()
    .from(schema.calendarPrintDayOverrides)
    .where(and(eq(schema.calendarPrintDayOverrides.pageId, pageId), eq(schema.calendarPrintDayOverrides.date, date)))
    .get()
  if (existing) {
    const patch: Record<string, unknown> = {inlineItemIds: JSON.stringify(ids), updatedAt: sql`datetime('now')`}
    if (flags.showNoKaya !== undefined) patch.showNoKaya = flags.showNoKaya
    if (flags.showNormalScheduleLabel !== undefined) patch.showNormalScheduleLabel = flags.showNormalScheduleLabel
    const row = db
      .update(schema.calendarPrintDayOverrides)
      .set(patch)
      .where(eq(schema.calendarPrintDayOverrides.id, existing.id))
      .returning()
      .get()
    return {row, created: false}
  }
  const row = db
    .insert(schema.calendarPrintDayOverrides)
    .values({
      pageId,
      date,
      inlineItemIds: JSON.stringify(ids),
      showNoKaya: flags.showNoKaya ?? false,
      showNormalScheduleLabel: flags.showNormalScheduleLabel ?? true,
    })
    .returning()
    .get()
  return {row, created: true}
}

function hasPageScheduleItems(pageId: number): boolean {
  const row = db
    .select({id: schema.normalScheduleItems.id})
    .from(schema.normalScheduleItems)
    .where(and(eq(schema.normalScheduleItems.scopeType, 'page'), eq(schema.normalScheduleItems.scopeId, pageId)))
    .limit(1)
    .get()
  return !!row
}

function clearInlineSelectionsForPage(pageId: number) {
  db.update(schema.calendarPrintDayOverrides)
    .set({inlineItemIds: '[]', updatedAt: sql`datetime('now')`})
    .where(eq(schema.calendarPrintDayOverrides.pageId, pageId))
    .run()
}

function writeScheduleItems(scopeType: 'default' | 'page', scopeId: number | null, items: ItemInput[]) {
  db.transaction((tx) => {
    // Load existing ids in scope so we can UPSERT and prune deleted rows.
    const existing = (
      scopeType === 'default'
        ? tx
            .select({id: schema.normalScheduleItems.id})
            .from(schema.normalScheduleItems)
            .where(eq(schema.normalScheduleItems.scopeType, 'default'))
            .all()
        : tx
            .select({id: schema.normalScheduleItems.id})
            .from(schema.normalScheduleItems)
            .where(
              and(eq(schema.normalScheduleItems.scopeType, 'page'), eq(schema.normalScheduleItems.scopeId, scopeId!)),
            )
            .all()
    ).map((r) => r.id)
    const existingSet = new Set(existing)
    const keptIds = new Set<number>()

    items.forEach((it, idx) => {
      const type = it.type === 'spacer' ? 'spacer' : 'line'
      const column = it.column === 2 ? 2 : 1
      const sortOrder = typeof it.sortOrder === 'number' ? it.sortOrder : (idx + 1) * 10
      const values = {
        type: type as 'line' | 'spacer',
        text: type === 'spacer' ? '' : String(it.text ?? ''),
        bold: !!it.bold,
        column,
        eligibleDays: normalizeEligibleDays(it.eligibleDays),
        hidden: !!it.hidden,
        sortOrder,
      }
      if (it.id != null && existingSet.has(it.id)) {
        tx.update(schema.normalScheduleItems).set(values).where(eq(schema.normalScheduleItems.id, it.id)).run()
        keptIds.add(it.id)
      } else {
        tx.insert(schema.normalScheduleItems)
          .values({
            ...values,
            scopeType,
            scopeId: scopeType === 'page' ? scopeId : null,
          })
          .run()
      }
    })

    // Prune rows that weren't in the input.
    for (const id of existing) {
      if (!keptIds.has(id)) {
        tx.delete(schema.normalScheduleItems).where(eq(schema.normalScheduleItems.id, id)).run()
      }
    }
  })
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

// Plain words for History entries: "Sat Jan 16".
function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

function titleLine(title: string): string {
  const first = title.split('\n').find((l) => l.trim()) ?? ''
  return first.trim() || 'NO KAYA or Choir'
}

function monthLabel(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`
}

function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
}

// The rule a request asks for: explicit (validated), else null so the caller decides.
function requestedRule(body: Record<string, unknown>): RepeatRule | null | 'invalid' {
  if (!('repeatRule' in body) || body.repeatRule == null) return null
  return parseRule(body.repeatRule) ?? 'invalid'
}

function listEvents(pageId: number) {
  return db
    .select()
    .from(schema.calendarPrintEvents)
    .where(eq(schema.calendarPrintEvents.pageId, pageId))
    .orderBy(
      asc(schema.calendarPrintEvents.date),
      asc(schema.calendarPrintEvents.sortOrder),
      asc(schema.calendarPrintEvents.id),
    )
    .all()
}

function yearCopyYears(source: Record<string, unknown>): {fromYear: number; toYear: number} | null {
  const fromYear = Number(source.from)
  const toYear = Number(source.to)
  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear) || fromYear === toYear) return null
  if (fromYear < 2000 || toYear < 2000 || fromYear > 2200 || toYear > 2200) return null
  return {fromYear, toYear}
}

function validMonth(year: number, month: number) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw badRequest('Invalid year or month')
  }
}

// ─── History (docs/adr/0041) ─────────────────────────────────────────────────

/** One page of the Calendar Print History, newest first. */
export function getCalendarPrintHistory(request: PageRequest = {}) {
  return listHistory(request)
}

export function undoCalendarPrint(): {description: string} {
  const done = undo()
  if (!done) throw new HttpError(409, 'Nothing to undo')
  return done
}

export function redoCalendarPrint(): {description: string} {
  const done = redo()
  if (!done) throw new HttpError(409, 'Nothing to redo')
  return done
}

/** Roll back every Change after this one. */
export function restoreCalendarPrint(id: number): {description: string} {
  const done = restoreTo(id)
  if (!done) throw notFound('History entry not found')
  return done
}

// ─── Year Copy (CONTEXT.md → Year Copy) ──────────────────────────────────────

/** GET /year-copy/preview?from=2026&to=2027 — what the confirm dialog says. */
export function getYearCopyPreview(query: Query) {
  const years = yearCopyYears(query)
  if (!years) throw badRequest('from and to years required')
  return previewYearCopy(years.fromYear, years.toYear)
}

/** POST /year-copy {from, to} — destructive for the target year; one Change. */
export function copyCalendarPrintYear(body: Body | undefined) {
  const years = yearCopyYears(body ?? {})
  if (!years) throw badRequest('from and to years required')
  return runYearCopy(years.fromYear, years.toYear)
}

// ─── Default Normal Schedule ─────────────────────────────────────────────────

export function getDefaultSchedule() {
  return {items: readScheduleItems(null)}
}

export function saveDefaultSchedule(body: Body | undefined) {
  const items = Array.isArray(body?.items) ? (body.items as ItemInput[]) : []
  recordChange('Edited the default Normal Schedule', () => writeScheduleItems('default', null, items))
  return {items: readScheduleItems(null)}
}

// ─── Events ──────────────────────────────────────────────────────────────────

export function updateCalendarPrintEvent(id: number, bodyInput: Body | undefined) {
  const body = bodyInput ?? {}
  const {date, title, style, sortOrder} = body as {date?: string; title?: string; style?: string; sortOrder?: number}

  const existing = db.select().from(schema.calendarPrintEvents).where(eq(schema.calendarPrintEvents.id, id)).get()
  if (!existing) throw notFound('Event not found')
  if (date != null && !isIsoDate(date)) throw badRequest('Invalid date')
  const asked = requestedRule(body)
  if (asked === 'invalid') throw badRequest('Invalid repeatRule')

  const nextDate = date ?? existing.date
  const nextTitle = title ?? existing.title
  const oldRule = parseRule(existing.repeatRule)
  // Moving an Event re-guesses its rule unless the form sent the one it showed.
  const nextRule = asked ?? (nextDate !== existing.date ? guessRule(nextTitle, nextDate) : oldRule)

  const parts: string[] = []
  if (nextDate !== existing.date) parts.push(`moved from ${shortDate(existing.date)} to ${shortDate(nextDate)}`)
  if (nextTitle !== existing.title) parts.push(`renamed from “${titleLine(existing.title)}”`)
  if (style != null && style !== existing.style) parts.push(`made ${style}`)
  if (nextRule && (!oldRule || !sameRule(nextRule, oldRule))) parts.push(`repeats: ${describeRule(nextRule)}`)
  const description = `Edited “${titleLine(nextTitle)}”${parts.length ? ` — ${parts.join('; ')}` : ''}`

  return recordChange(description, () => {
    // A date in another month belongs on that month's page.
    const [y, m] = nextDate.split('-').map(Number)
    const page = getOrCreatePage(y, m)
    return db
      .update(schema.calendarPrintEvents)
      .set({
        pageId: page.id,
        date: nextDate,
        title: title ?? undefined,
        style: (style as 'bold' | 'regular' | undefined) ?? undefined,
        sortOrder: sortOrder ?? undefined,
        repeatRule: nextRule ? JSON.stringify(nextRule) : undefined,
      })
      .where(eq(schema.calendarPrintEvents.id, id))
      .returning()
      .get()
  })
}

export function deleteCalendarPrintEvent(id: number): {success: true} {
  const existing = db.select().from(schema.calendarPrintEvents).where(eq(schema.calendarPrintEvents.id, id)).get()
  if (!existing) throw notFound('Event not found')
  recordChange(`Deleted “${titleLine(existing.title)}” from ${shortDate(existing.date)}`, () =>
    db.delete(schema.calendarPrintEvents).where(eq(schema.calendarPrintEvents.id, id)).run(),
  )
  return {success: true}
}

/** POST /:year/:month/events (201). */
export function createCalendarPrintEvent(year: number, month: number, bodyInput: Body | undefined) {
  const body = bodyInput ?? {}
  const {date, title, style, sortOrder} = body as {date?: string; title?: string; style?: string; sortOrder?: number}

  if (!date || title === undefined || title === null || !style) throw badRequest('date, title, and style are required')
  if (style !== 'bold' && style !== 'regular') throw badRequest('Invalid style')
  if (!String(title).trim()) throw badRequest('Title is required')
  if (!isIsoDate(date)) throw badRequest('Invalid date')
  const asked = requestedRule(body)
  if (asked === 'invalid') throw badRequest('Invalid repeatRule')
  const rule = asked ?? guessRule(String(title), date)

  return recordChange(`Added “${titleLine(String(title))}” on ${shortDate(date)}`, () => {
    const page = getOrCreatePage(year, month)
    return db
      .insert(schema.calendarPrintEvents)
      .values({
        pageId: page.id,
        date,
        title: String(title),
        style: style as 'bold' | 'regular',
        sortOrder: sortOrder ?? 0,
        repeatRule: JSON.stringify(rule),
      })
      .returning()
      .get()
  })
}

// ─── Pages ───────────────────────────────────────────────────────────────────

/** GET /:year/:month: the page (created on first read) with its Events, schedule lines and Day Overrides. */
export function getCalendarPrintPage(year: number, month: number) {
  validMonth(year, month)
  const page = getOrCreatePage(year, month)
  const events = listEvents(page.id)
  const scheduleItems = readScheduleItems(page.id)
  const dayOverrides = listDayOverrides(page.id)
  return {page, events, scheduleItems, dayOverrides}
}

export function updateCalendarPrintPage(year: number, month: number, bodyInput: Body | undefined) {
  validMonth(year, month)

  const page = getOrCreatePage(year, month)
  const body = bodyInput ?? {}
  const {scheduleItems} = body

  // Only update page fields that were explicitly included in the request body — avoids
  // wiping theme/verse when a caller only wants to update scheduleItems.
  const patch: Record<string, unknown> = {updatedAt: sql`datetime('now')`}
  if ('theme' in body) patch.theme = body.theme ?? null
  if ('themeColor' in body) patch.themeColor = body.themeColor ?? null
  if ('themePlacement' in body) patch.themePlacement = body.themePlacement ?? null
  if ('versePlacement' in body) patch.versePlacement = body.versePlacement ?? null
  if ('schedulePlacement' in body) patch.schedulePlacement = body.schedulePlacement ?? null
  if ('verseText' in body) patch.verseText = body.verseText ?? null
  if ('verseReference' in body) patch.verseReference = body.verseReference ?? null
  if ('hideNormalScheduleFooter' in body) patch.hideNormalScheduleFooter = !!body.hideNormalScheduleFooter
  if ('titleAtTop' in body) patch.titleAtTop = !!body.titleAtTop

  const label = monthLabel(year, month)
  const description =
    scheduleItems === null
      ? `Put ${label} back on the default schedule`
      : Array.isArray(scheduleItems)
        ? `Edited ${label}'s schedule override`
        : `Edited ${label} page details`

  return recordChange(description, () => {
    const row = db
      .update(schema.calendarPrintPages)
      .set(patch)
      .where(eq(schema.calendarPrintPages.id, page.id))
      .returning()
      .get()

    // scheduleItems handling: null/undefined → no change (or revert override if explicit null)
    if (scheduleItems === null) {
      // Revert to default — drop any page items + clear inline selections (scope change).
      const had = hasPageScheduleItems(page.id)
      if (had) {
        db.delete(schema.normalScheduleItems)
          .where(and(eq(schema.normalScheduleItems.scopeType, 'page'), eq(schema.normalScheduleItems.scopeId, page.id)))
          .run()
        clearInlineSelectionsForPage(page.id)
      }
    } else if (Array.isArray(scheduleItems)) {
      const had = hasPageScheduleItems(page.id)
      writeScheduleItems('page', page.id, scheduleItems as ItemInput[])
      if (!had) {
        // Scope changed default → override. Inline selections referenced default ids; clear.
        clearInlineSelectionsForPage(page.id)
      }
    }
    return row
  })
}

// ─── Day Overrides ───────────────────────────────────────────────────────────

/** POST /:year/:month/day-overrides: the row, and whether it was created (201) or updated (200). */
export function upsertCalendarPrintDayOverride(year: number, month: number, bodyInput: Body | undefined) {
  const body = bodyInput ?? {}
  const {date, inlineItemIds} = body as {date?: string; inlineItemIds?: unknown}
  if (!date || !Array.isArray(inlineItemIds)) throw badRequest('date and inlineItemIds[] required')
  const ids = (inlineItemIds as unknown[]).map((n) => Number(n)).filter((n) => Number.isInteger(n))
  const showNoKayaProvided = 'showNoKaya' in body
  const showNoKaya = !!body.showNoKaya
  const showLabelProvided = 'showNormalScheduleLabel' in body
  const showNormalScheduleLabel = showLabelProvided ? !!body.showNormalScheduleLabel : true
  return recordChange(`Changed what ${shortDate(date)} shows`, () => {
    const page = getOrCreatePage(year, month)
    return upsertDayOverride(page.id, date, ids, {
      showNoKaya: showNoKayaProvided ? showNoKaya : undefined,
      showNormalScheduleLabel: showLabelProvided ? showNormalScheduleLabel : undefined,
    })
  })
}

/**
 * POST /:year/:month/day-overrides/apply — "Apply to all Sundays in May" as one Change. Empty ids +
 * no No Kaya clears the override (back to the default label).
 */
export function applyCalendarPrintDayOverride(year: number, month: number, bodyInput: Body | undefined) {
  const body = bodyInput ?? {}
  const {dates, inlineItemIds, sourceDate} = body as {dates?: unknown; inlineItemIds?: unknown; sourceDate?: unknown}
  if (!Array.isArray(dates) || !dates.every(isIsoDate) || !Array.isArray(inlineItemIds)) {
    throw badRequest('dates[] and inlineItemIds[] required')
  }
  const ids = (inlineItemIds as unknown[]).map((n) => Number(n)).filter((n) => Number.isInteger(n))
  const showNoKaya = !!body.showNoKaya
  const showNormalScheduleLabel = 'showNormalScheduleLabel' in body ? !!body.showNormalScheduleLabel : true
  const weekday = isIsoDate(sourceDate)
    ? new Date(`${sourceDate}T00:00:00Z`).toLocaleDateString('en-US', {weekday: 'long', timeZone: 'UTC'})
    : 'day'
  recordChange(`Applied one schedule to every ${weekday} in ${monthLabel(year, month)}`, () => {
    const page = getOrCreatePage(year, month)
    for (const date of dates as string[]) {
      if (ids.length === 0 && !showNoKaya) {
        db.delete(schema.calendarPrintDayOverrides)
          .where(
            and(eq(schema.calendarPrintDayOverrides.pageId, page.id), eq(schema.calendarPrintDayOverrides.date, date)),
          )
          .run()
      } else {
        upsertDayOverride(page.id, date, ids, {showNoKaya, showNormalScheduleLabel})
      }
    }
  })
  return {success: true as const, count: dates.length}
}

export function deleteCalendarPrintDayOverride(id: number): {success: true} {
  const existing = db
    .select()
    .from(schema.calendarPrintDayOverrides)
    .where(eq(schema.calendarPrintDayOverrides.id, id))
    .get()
  if (!existing) throw notFound('Day override not found')
  recordChange(`Put ${shortDate(existing.date)} back on the Normal Schedule label`, () =>
    db.delete(schema.calendarPrintDayOverrides).where(eq(schema.calendarPrintDayOverrides.id, id)).run(),
  )
  return {success: true}
}
