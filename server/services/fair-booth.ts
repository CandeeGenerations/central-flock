import {and, desc, eq, inArray, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import type {FairBoothFairRole, FairBoothShiftRole} from '../db/schema-fair-booth.js'
import {badRequest, notFound} from '../lib/http-error.js'
import {
  type FireResult,
  fireReminderRun,
  getReminderSendTime,
  resolveReminderRun,
  sendAtForTargetDay,
} from './fair-booth-reminders.js'
import {processSendJob} from './messages.js'
import {getSetting, setSetting} from './settings.js'

// Fair Booth schedules: the envelope, per-schedule roster attributes, signups and the Reminder Runs
// (queue, preview, cancel, reschedule, send now). Served by server/routes/fair-booth.ts (Express, the
// legacy entry) and, under TanStack Start, by src/lib/server-fns/fair-booth.functions.ts. Expected
// failures throw HttpError with the status and message /api answered with.
//
// Sending: "send now" goes through fireReminderRun, the path the reminder poller uses, which records
// the Run as completed (with its message) before the send starts. fireReminderRun first claims the
// Run with one conditional UPDATE (sending, unless already sending or completed), so a second "send
// now", or the poller working from a stale list, can't send it again. The send itself is the ordinary Messages
// queue (processSendJob), whose state lives in processState(), shared by every copy of this module.

// Remembers the last template used for reminders, so queuing next year doesn't
// need the picker again.
const REMINDER_TEMPLATE_KEY = 'schedules.fairBooth.reminderTemplateId'

type ScheduleRow = typeof schema.schedules.$inferSelect
type RosterAttrRow = typeof schema.fairBoothRosterAttrs.$inferSelect
type SignupRow = typeof schema.fairBoothSignups.$inferSelect
type PersonRow = typeof schema.people.$inferSelect
type RunRow = typeof schema.fairBoothReminderRuns.$inferSelect
type MessageRow = typeof schema.messages.$inferSelect

// ── Helpers ────────────────────────────────────────────────────────────

export function isFridayDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getDay() === 5
}

export function plusDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + n)
  const yy = dt.getFullYear()
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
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

export function defaultScopeLabel(scopeStart: string): string {
  const scopeEnd = plusDays(scopeStart, 8)
  const [, sm, sd] = scopeStart.split('-').map(Number)
  const [ey, em, ed] = scopeEnd.split('-').map(Number)
  const startMonth = MONTH_NAMES[sm - 1]
  const endMonth = MONTH_NAMES[em - 1]
  if (sm === em) return `${startMonth} ${sd}–${ed}, ${ey}`
  return `${startMonth} ${sd}–${endMonth} ${ed}, ${ey}`
}

const TWO_SLOT_DOW = new Set([0, 2, 6]) // Sun, Tue, Sat

type Slot = {startMinute: number; endMinute: number}

export function slotsForDate(date: string): Slot[] {
  const [y, m, d] = date.split('-').map(Number)
  const dow = new Date(y, m - 1, d).getDay()
  if (TWO_SLOT_DOW.has(dow)) {
    return [
      {startMinute: 14 * 60, endMinute: 18 * 60},
      {startMinute: 18 * 60, endMinute: 22 * 60},
    ]
  }
  return [{startMinute: 17 * 60, endMinute: 22 * 60}]
}

/** The slot a signup mostly overlaps (the first on a tie). */
export function slotIdxFor(signupStart: number, signupEnd: number, slots: Slot[]): number {
  if (slots.length === 1) return 0
  let bestIdx = 0
  let bestOverlap = -1
  for (let i = 0; i < slots.length; i++) {
    const a = Math.max(signupStart, slots[i].startMinute)
    const b = Math.min(signupEnd, slots[i].endMinute)
    const ov = Math.max(0, b - a)
    if (ov > bestOverlap) {
      bestOverlap = ov
      bestIdx = i
    }
  }
  return bestIdx
}

function rosterPersonIds(): number[] {
  const row = db
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.key, 'schedules.fairBooth.rosterGroupIds'))
    .get()
  if (!row) return []
  let ids: number[]
  try {
    ids = JSON.parse(row.value)
  } catch {
    return []
  }
  if (!Array.isArray(ids) || ids.length === 0) return []
  const members = db
    .select({personId: schema.peopleGroups.personId})
    .from(schema.peopleGroups)
    .where(inArray(schema.peopleGroups.groupId, ids))
    .all()
  return Array.from(new Set(members.map((m) => m.personId)))
}

// ── Envelope CRUD ──────────────────────────────────────────────────────

export function listFairBoothSchedules(): (ScheduleRow & {signupCount: number})[] {
  const rows = db
    .select()
    .from(schema.schedules)
    .where(eq(schema.schedules.scheduleType, 'fair_booth'))
    .orderBy(desc(schema.schedules.scopeStart))
    .all()
  const counts = db
    .select({
      scheduleId: schema.fairBoothSignups.scheduleId,
      n: sql<number>`count(*)`.as('n'),
    })
    .from(schema.fairBoothSignups)
    .groupBy(schema.fairBoothSignups.scheduleId)
    .all()
  const byId = new Map(counts.map((c) => [c.scheduleId, c.n]))
  return rows.map((r) => ({...r, signupCount: byId.get(r.id) ?? 0}))
}

/** POST /api/schedules/fair-booth. Answered with 201. */
export function createFairBoothSchedule(b: {scopeStart?: string; scopeLabel?: string}): ScheduleRow {
  if (!b.scopeStart || !isFridayDate(b.scopeStart)) throw badRequest('scopeStart must be a Friday (YYYY-MM-DD)')
  const scopeEnd = plusDays(b.scopeStart, 8)
  const label = b.scopeLabel?.trim() || defaultScopeLabel(b.scopeStart)
  return db
    .insert(schema.schedules)
    .values({
      scheduleType: 'fair_booth',
      scopeKind: 'date_range',
      scopeStart: b.scopeStart,
      scopeEnd,
      scopeLabel: label,
    })
    .returning()
    .get()
}

export function getFairBoothSchedule(id: number): {
  schedule: ScheduleRow
  people: PersonRow[]
  rosterPersonIds: number[]
  rosterAttrs: RosterAttrRow[]
  signups: SignupRow[]
} {
  const sch = db.select().from(schema.schedules).where(eq(schema.schedules.id, id)).get()
  if (!sch || sch.scheduleType !== 'fair_booth') throw notFound('Fair booth schedule not found')
  const personIds = rosterPersonIds()
  const peopleRows =
    personIds.length === 0 ? [] : db.select().from(schema.people).where(inArray(schema.people.id, personIds)).all()
  const attrs = db
    .select()
    .from(schema.fairBoothRosterAttrs)
    .where(eq(schema.fairBoothRosterAttrs.scheduleId, id))
    .all()
  const signups = db.select().from(schema.fairBoothSignups).where(eq(schema.fairBoothSignups.scheduleId, id)).all()
  // Include people who have signups but are no longer in the live roster
  // Group (preserves their grid presence; UI surfaces soft warning).
  const orphanIds = signups.map((s) => s.personId).filter((pid) => !personIds.includes(pid))
  const orphans =
    orphanIds.length === 0 ? [] : db.select().from(schema.people).where(inArray(schema.people.id, orphanIds)).all()
  return {
    schedule: sch,
    people: [...peopleRows, ...orphans],
    rosterPersonIds: personIds,
    rosterAttrs: attrs,
    signups,
  }
}

export function updateFairBoothSchedule(id: number, b: {scopeStart?: string; scopeLabel?: string}): ScheduleRow {
  const updates: Partial<typeof schema.schedules.$inferInsert> = {
    updatedAt: new Date().toISOString(),
  }
  if (b.scopeStart !== undefined) {
    if (!isFridayDate(b.scopeStart)) throw badRequest('scopeStart must be a Friday')
    updates.scopeStart = b.scopeStart
    updates.scopeEnd = plusDays(b.scopeStart, 8)
  }
  if (typeof b.scopeLabel === 'string') updates.scopeLabel = b.scopeLabel
  const row = db
    .update(schema.schedules)
    .set(updates)
    .where(and(eq(schema.schedules.id, id), eq(schema.schedules.scheduleType, 'fair_booth')))
    .returning()
    .get()
  if (!row) throw notFound('Fair booth schedule not found')
  return row
}

export function deleteFairBoothSchedule(id: number): {success: true} {
  db.delete(schema.schedules)
    .where(and(eq(schema.schedules.id, id), eq(schema.schedules.scheduleType, 'fair_booth')))
    .run()
  return {success: true}
}

// ── Roster attrs (sparse per-schedule per-person) ──────────────────────

export interface RosterAttrsBody {
  fairRole?: FairBoothFairRole
  initialsOverride?: string | null
  nameOverride?: string | null
  manualInclude?: boolean
}

/** PUT /api/schedules/fair-booth/:id/roster-attrs/:personId: `created` → Express answers 201. */
export function upsertRosterAttrs(
  scheduleId: number,
  personId: number,
  b: RosterAttrsBody,
): {row: RosterAttrRow; created: boolean} {
  const existing = db
    .select()
    .from(schema.fairBoothRosterAttrs)
    .where(
      and(eq(schema.fairBoothRosterAttrs.scheduleId, scheduleId), eq(schema.fairBoothRosterAttrs.personId, personId)),
    )
    .get()
  const now = new Date().toISOString()
  if (existing) {
    const updates: Partial<typeof schema.fairBoothRosterAttrs.$inferInsert> = {updatedAt: now}
    if (b.fairRole !== undefined) updates.fairRole = b.fairRole
    if (b.initialsOverride !== undefined)
      updates.initialsOverride =
        b.initialsOverride === null || b.initialsOverride.trim() === '' ? null : b.initialsOverride.trim()
    if (b.nameOverride !== undefined)
      updates.nameOverride = b.nameOverride === null || b.nameOverride.trim() === '' ? null : b.nameOverride.trim()
    if (b.manualInclude !== undefined) updates.manualInclude = b.manualInclude
    const row = db
      .update(schema.fairBoothRosterAttrs)
      .set(updates)
      .where(eq(schema.fairBoothRosterAttrs.id, existing.id))
      .returning()
      .get()
    return {row, created: false}
  }
  const row = db
    .insert(schema.fairBoothRosterAttrs)
    .values({
      scheduleId,
      personId,
      fairRole: b.fairRole ?? 'worker',
      initialsOverride: b.initialsOverride && b.initialsOverride.trim() !== '' ? b.initialsOverride.trim() : null,
      nameOverride: b.nameOverride && b.nameOverride.trim() !== '' ? b.nameOverride.trim() : null,
      manualInclude: b.manualInclude ?? false,
    })
    .returning()
    .get()
  return {row, created: true}
}

export function deleteRosterAttrs(scheduleId: number, personId: number): {success: true} {
  db.delete(schema.fairBoothRosterAttrs)
    .where(
      and(eq(schema.fairBoothRosterAttrs.scheduleId, scheduleId), eq(schema.fairBoothRosterAttrs.personId, personId)),
    )
    .run()
  return {success: true}
}

// ── Signups ────────────────────────────────────────────────────────────

export interface SignupBody {
  personId: number
  dayDate: string
  startMinute: number
  endMinute: number
  shiftRole: FairBoothShiftRole
  sortOrder?: number
  displayRowOverride?: number | null
}

/** The field checks a signup must pass before it touches the database, or null. */
export function signupFieldProblem(b: SignupBody): string | null {
  if (!b.dayDate || !/^\d{4}-\d{2}-\d{2}$/.test(b.dayDate)) return 'dayDate required (YYYY-MM-DD)'
  if (b.startMinute % 30 !== 0 || b.endMinute % 30 !== 0) return 'start/end minute must be 30-min aligned'
  if (b.endMinute <= b.startMinute) return 'endMinute must be > startMinute'
  if (b.shiftRole !== 'worker' && b.shiftRole !== 'asst_unit' && b.shiftRole !== 'unit_leader')
    return 'invalid shiftRole'
  return null
}

function validateSignup(scheduleId: number, b: SignupBody, ignoreId?: number): string | null {
  const problem = signupFieldProblem(b)
  if (problem) return problem
  // Only the Unit Leader is capped at one per slot — there is exactly one
  // person in charge. Asst Unit Leaders are unbounded (amends ADR 0009).
  if (b.shiftRole === 'unit_leader') {
    const slots = slotsForDate(b.dayDate)
    // Find which slot this signup primarily occupies.
    let mySlot: Slot | null = null
    let best = -1
    for (const s of slots) {
      const a = Math.max(b.startMinute, s.startMinute)
      const c = Math.min(b.endMinute, s.endMinute)
      const overlap = Math.max(0, c - a)
      if (overlap > best) {
        best = overlap
        mySlot = s
      }
    }
    if (mySlot) {
      const same = db
        .select()
        .from(schema.fairBoothSignups)
        .where(
          and(
            eq(schema.fairBoothSignups.scheduleId, scheduleId),
            eq(schema.fairBoothSignups.dayDate, b.dayDate),
            eq(schema.fairBoothSignups.shiftRole, b.shiftRole),
          ),
        )
        .all()
      for (const other of same) {
        if (ignoreId !== undefined && other.id === ignoreId) continue
        // Same slot match?
        let otherSlot: Slot | null = null
        let otherBest = -1
        for (const s of slots) {
          const a = Math.max(other.startMinute, s.startMinute)
          const c = Math.min(other.endMinute, s.endMinute)
          const overlap = Math.max(0, c - a)
          if (overlap > otherBest) {
            otherBest = overlap
            otherSlot = s
          }
        }
        if (otherSlot && otherSlot.startMinute === mySlot.startMinute) {
          return 'Slot already has a Unit Leader'
        }
      }
    }
  }
  return null
}

/** GET /api/schedules/fair-booth/:id/signups?day=. */
export function listSignups(scheduleId: number, day: unknown): SignupRow[] {
  const d = typeof day === 'string' ? day : undefined
  let where: ReturnType<typeof and> = eq(schema.fairBoothSignups.scheduleId, scheduleId)
  if (d) where = and(where, eq(schema.fairBoothSignups.dayDate, d))
  return db.select().from(schema.fairBoothSignups).where(where).all()
}

// Next sort_order so a new signup lands at the BOTTOM of its slot.
// Uses the same peer grouping as the move endpoint (schedule, day, role, slot)
// and appends after the current max rather than defaulting to 0 (which would tie
// with reordered peers and surface the new row near the top).
function nextSortOrderForSlot(scheduleId: number, b: SignupBody): number {
  const slots = slotsForDate(b.dayDate)
  const mySlotIdx = slotIdxFor(b.startMinute, b.endMinute, slots)
  const peers = db
    .select()
    .from(schema.fairBoothSignups)
    .where(
      and(
        eq(schema.fairBoothSignups.scheduleId, scheduleId),
        eq(schema.fairBoothSignups.dayDate, b.dayDate),
        eq(schema.fairBoothSignups.shiftRole, b.shiftRole),
      ),
    )
    .all()
    .filter((p) => slotIdxFor(p.startMinute, p.endMinute, slots) === mySlotIdx)
  if (peers.length === 0) return 0
  return Math.max(...peers.map((p) => p.sortOrder)) + 1
}

/** POST /api/schedules/fair-booth/:id/signups. Answered with 201. */
export function createSignup(scheduleId: number, b: SignupBody): SignupRow {
  const err = validateSignup(scheduleId, b)
  if (err) throw badRequest(err)
  return db
    .insert(schema.fairBoothSignups)
    .values({
      scheduleId,
      personId: b.personId,
      dayDate: b.dayDate,
      startMinute: b.startMinute,
      endMinute: b.endMinute,
      shiftRole: b.shiftRole,
      sortOrder: b.sortOrder ?? nextSortOrderForSlot(scheduleId, b),
      displayRowOverride: b.displayRowOverride ?? null,
    })
    .returning()
    .get()
}

export function updateSignup(scheduleId: number, signupId: number, b: Partial<SignupBody>): SignupRow {
  const existing = db.select().from(schema.fairBoothSignups).where(eq(schema.fairBoothSignups.id, signupId)).get()
  if (!existing || existing.scheduleId !== scheduleId) throw notFound('Signup not found')
  const merged: SignupBody = {
    personId: b.personId ?? existing.personId,
    dayDate: b.dayDate ?? existing.dayDate,
    startMinute: b.startMinute ?? existing.startMinute,
    endMinute: b.endMinute ?? existing.endMinute,
    shiftRole: (b.shiftRole ?? existing.shiftRole) as FairBoothShiftRole,
    sortOrder: b.sortOrder ?? existing.sortOrder,
    displayRowOverride: b.displayRowOverride === undefined ? existing.displayRowOverride : b.displayRowOverride,
  }
  const err = validateSignup(scheduleId, merged, signupId)
  if (err) throw badRequest(err)
  return db
    .update(schema.fairBoothSignups)
    .set({
      personId: merged.personId,
      dayDate: merged.dayDate,
      startMinute: merged.startMinute,
      endMinute: merged.endMinute,
      shiftRole: merged.shiftRole,
      sortOrder: merged.sortOrder ?? 0,
      displayRowOverride: merged.displayRowOverride ?? null,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(schema.fairBoothSignups.id, signupId))
    .returning()
    .get()
}

export function deleteSignup(scheduleId: number, signupId: number): {success: true} {
  db.delete(schema.fairBoothSignups)
    .where(and(eq(schema.fairBoothSignups.scheduleId, scheduleId), eq(schema.fairBoothSignups.id, signupId)))
    .run()
  return {success: true}
}

/** POST .../signups/:signupId/move: swap with the neighbour in its slot (same day and role). */
export function moveSignup(signupId: number, direction: unknown): {success: true} {
  const me = db.select().from(schema.fairBoothSignups).where(eq(schema.fairBoothSignups.id, signupId)).get()
  if (!me) throw notFound('Signup not found')
  const slots = slotsForDate(me.dayDate)
  const mySlotIdx = slotIdxFor(me.startMinute, me.endMinute, slots)
  // Peers: same schedule, day, shift_role, AND same slot.
  const peers = db
    .select()
    .from(schema.fairBoothSignups)
    .where(
      and(
        eq(schema.fairBoothSignups.scheduleId, me.scheduleId),
        eq(schema.fairBoothSignups.dayDate, me.dayDate),
        eq(schema.fairBoothSignups.shiftRole, me.shiftRole),
      ),
    )
    .all()
    .filter((p) => slotIdxFor(p.startMinute, p.endMinute, slots) === mySlotIdx)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
  // Normalize: rewrite sequential sort_order 0..N-1 in case ties existed.
  for (let i = 0; i < peers.length; i++) {
    if (peers[i].sortOrder !== i) {
      db.update(schema.fairBoothSignups)
        .set({sortOrder: i, updatedAt: new Date().toISOString()})
        .where(eq(schema.fairBoothSignups.id, peers[i].id))
        .run()
      peers[i].sortOrder = i
    }
  }
  const idx = peers.findIndex((p) => p.id === signupId)
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1
  if (swapIdx < 0 || swapIdx >= peers.length) return {success: true}
  const other = peers[swapIdx]
  const meNewOrder = other.sortOrder
  const otherNewOrder = peers[idx].sortOrder
  db.update(schema.fairBoothSignups)
    .set({sortOrder: meNewOrder, updatedAt: new Date().toISOString()})
    .where(eq(schema.fairBoothSignups.id, me.id))
    .run()
  db.update(schema.fairBoothSignups)
    .set({sortOrder: otherNewOrder, updatedAt: new Date().toISOString()})
    .where(eq(schema.fairBoothSignups.id, other.id))
    .run()
  return {success: true}
}

/** The display row a row move leaves: up stops at 0, reset clears it, anything else keeps it. */
export function nextDisplayRow(current: number | null, direction: unknown): number | null {
  if (direction === 'reset') return null
  if (direction === 'up') return Math.max(0, (current ?? 0) - 1)
  if (direction === 'down') return (current ?? 0) + 1
  return current
}

export function moveSignupRow(signupId: number, direction: unknown): {displayRowOverride: number | null} {
  const me = db.select().from(schema.fairBoothSignups).where(eq(schema.fairBoothSignups.id, signupId)).get()
  if (!me) throw notFound('Signup not found')
  const next = nextDisplayRow(me.displayRowOverride, direction)
  db.update(schema.fairBoothSignups)
    .set({displayRowOverride: next, updatedAt: new Date().toISOString()})
    .where(eq(schema.fairBoothSignups.id, signupId))
    .run()
  return {displayRowOverride: next}
}

// ── Reminder Runs ──────────────────────────────────────────────────────
// Nightly "you're up next" texts. A Run is a standing instruction, not
// rendered text — see docs/adr/0018-fair-booth-reminder-runs.md.

// GET /:id/reminders — the queue, with a LIVE recipient count per Run.
// The count is computed now, not stored, so it reflects signups made since
// the Run was queued. That's the whole point of the feature.
export function listReminderRuns(scheduleId: number): {
  sendTime: string
  runs: (RunRow & {recipientCount: number; message: MessageRow | null})[]
} {
  const runs = db
    .select()
    .from(schema.fairBoothReminderRuns)
    .where(eq(schema.fairBoothReminderRuns.scheduleId, scheduleId))
    .orderBy(schema.fairBoothReminderRuns.targetDay)
    .all()

  const counts = db
    .select({
      dayDate: schema.fairBoothSignups.dayDate,
      n: sql<number>`count(distinct ${schema.fairBoothSignups.personId})`.as('n'),
    })
    .from(schema.fairBoothSignups)
    .where(eq(schema.fairBoothSignups.scheduleId, scheduleId))
    .groupBy(schema.fairBoothSignups.dayDate)
    .all()
  const byDay = new Map(counts.map((c) => [c.dayDate, c.n]))

  const sent = runs.filter((r) => r.messageId != null).map((r) => r.messageId as number)
  const msgs = sent.length ? db.select().from(schema.messages).where(inArray(schema.messages.id, sent)).all() : []
  const msgById = new Map(msgs.map((m) => [m.id, m]))

  return {
    sendTime: getReminderSendTime(),
    runs: runs.map((r) => ({
      ...r,
      recipientCount: byDay.get(r.targetDay) ?? 0,
      message: r.messageId != null ? (msgById.get(r.messageId) ?? null) : null,
    })),
  }
}

// POST /:id/reminders — queue one Run per fair day. Idempotent: the unique
// index on (schedule_id, target_day) means re-running this can never create a
// second Run for a day, so it doubles as "re-time everything to the current
// setting" for days not yet sent. Answered with 201.
export function queueReminderRuns(scheduleId: number, b: {templateId?: number}): {created: number; total: number} {
  const {templateId} = b
  const schedule = db.select().from(schema.schedules).where(eq(schema.schedules.id, scheduleId)).get()
  if (!schedule?.scopeStart) throw notFound('Fair booth schedule not found')

  const tid = templateId ?? Number(getSetting(REMINDER_TEMPLATE_KEY) || 0)
  const template = tid ? db.select().from(schema.templates).where(eq(schema.templates.id, tid)).get() : undefined
  if (!template) throw badRequest('Pick a template for the reminders')
  // Validate up front rather than discovering it at 7 PM. The resolver
  // re-checks at fire time, since the template can be edited in between.
  if (!template.content.includes('{{timeSlot}}')) {
    throw badRequest(`Template "${template.name}" must contain {{timeSlot}}`)
  }
  if (templateId) setSetting(REMINDER_TEMPLATE_KEY, String(templateId))

  const sendTime = getReminderSendTime()
  const days = Array.from({length: 9}, (_, i) => plusDays(schedule.scopeStart as string, i))
  let created = 0
  for (const targetDay of days) {
    const existing = db
      .select()
      .from(schema.fairBoothReminderRuns)
      .where(
        and(
          eq(schema.fairBoothReminderRuns.scheduleId, scheduleId),
          eq(schema.fairBoothReminderRuns.targetDay, targetDay),
        ),
      )
      .get()
    if (existing) continue
    db.insert(schema.fairBoothReminderRuns)
      .values({
        scheduleId,
        targetDay,
        templateId: template.id,
        scheduledAt: sendAtForTargetDay(targetDay, sendTime),
      })
      .run()
    created++
  }
  return {created, total: days.length}
}

function getRun(runId: number): RunRow {
  const run = db.select().from(schema.fairBoothReminderRuns).where(eq(schema.fairBoothReminderRuns.id, runId)).get()
  if (!run) throw notFound('Reminder run not found')
  return run
}

// GET /reminders/:runId/preview — every recipient, fully rendered, via the
// same resolver the send uses. Not a sample and not a re-implementation.
export function previewReminderRun(runId: number) {
  const run = getRun(runId)
  const {recipients, error} = resolveReminderRun(run)
  return {targetDay: run.targetDay, scheduledAt: run.scheduledAt, status: run.status, error, recipients}
}

export function cancelReminderRun(runId: number): {success: true} {
  const run = getRun(runId)
  if (run.status !== 'scheduled' && run.status !== 'past_due') {
    throw badRequest(`Cannot cancel a run that is ${run.status}`)
  }
  db.update(schema.fairBoothReminderRuns)
    .set({status: 'canceled', updatedAt: sql`(datetime('now'))`})
    .where(eq(schema.fairBoothReminderRuns.id, runId))
    .run()
  return {success: true}
}

// Re-queue a canceled/past_due/skipped Run at its original time.
export function rescheduleReminderRun(runId: number): {success: true} {
  const run = getRun(runId)
  if (run.status === 'completed' || run.status === 'sending') {
    throw badRequest(`Cannot reschedule a run that is ${run.status}`)
  }
  db.update(schema.fairBoothReminderRuns)
    .set({
      status: 'scheduled',
      error: null,
      scheduledAt: sendAtForTargetDay(run.targetDay),
      updatedAt: sql`(datetime('now'))`,
    })
    .where(eq(schema.fairBoothReminderRuns.id, runId))
    .run()
  return {success: true}
}

// Fire immediately, ignoring scheduled_at and the late cutoff. fireReminderRun claims the Run with one
// conditional update, so this can't send a Run the poller (or another click) is already sending.
export async function sendReminderRunNow(runId: number): Promise<FireResult> {
  const run = getRun(runId)
  if (run.status === 'completed' || run.status === 'sending') throw badRequest(`Run already ${run.status}`)
  const result = await fireReminderRun(run, processSendJob)
  // Lost the claim to the poller or another click between the check above and the send.
  if (!result) throw badRequest(`Run already ${getRun(runId).status}`)
  return result
}
