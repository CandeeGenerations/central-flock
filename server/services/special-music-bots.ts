import {and, asc, between, eq, inArray} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {badRequest, notFound} from '../lib/http-error.js'
import {type DoubleBooking, findForSpecialMusic} from './double-booking.js'
import {firstSundayOnOrAfter, parseGuests, shiftDate, specialMusicServiceTimeIds} from './special-music-cells.js'
import {localToday, recordSpecialChange} from './special-music-history.js'
import type {SpecialType} from './specials.js'

// The Special Music Schedule for Bots (plans/central-flock-mcp.md decisions 22 and 23). A Bot names a
// schedule and its cells (a Sunday and a service), never loose Specials; each filled cell is still its
// special_music row (ADR 0006). It can switch two cells (they trade everything but their date and
// service) or replace what one cell holds. Each write is one Change in Special Music History, worded
// with the Bot's name when the caller wraps it in `byBot`. A Final schedule is edited in place and
// stays Final; the reply lists whose dates changed so Tyler re-sends their Recipient Copies. A Double
// Booking comes back as a warning, never a refusal.

type SpecialRow = typeof schema.specialMusic.$inferSelect
type ScheduleRow = typeof schema.schedules.$inferSelect
type PerformerRow = typeof schema.specialMusicPerformers.$inferSelect

const KINDS: SpecialType[] = ['solo', 'duet', 'trio', 'group', 'instrumental', 'other']
const COUNTED_KINDS: SpecialType[] = ['solo', 'duet', 'trio', 'group']

export interface BotScheduleSummary {
  id: number
  label: string
  from: string
  to: string
  final: boolean
  link: string
}

export interface BotPerson {
  personId: number
  name: string
}

export interface BotCell {
  date: string // YYYY-MM-DD, a Sunday
  service: string
  /** No Special in this cell yet. */
  empty: boolean
  specialId: number | null
  kind: SpecialType | null
  people: BotPerson[]
  guests: string[]
  song: string | null
  occasion: string | null
  notes: string | null
  status: SpecialRow['status'] | null
}

export interface BotCellChange {
  before: BotCell
  after: BotCell
}

export interface BotAffectedPerson extends BotPerson {
  /** The cells (date and service) the person had before, and has now, among the ones changed. */
  was: string[]
  now: string[]
}

export interface BotSpecialMusicWrite {
  schedule: BotScheduleSummary
  changes: BotCellChange[]
  /** People whose dates changed: re-send their Recipient Copies from the schedule's link. */
  affected: BotAffectedPerson[]
  /** Double Bookings in the changed cells: a nursery worker also singing at that service. */
  warnings: string[]
  note: string | null
}

export const scheduleLink = (origin: string, id: number) => `${origin}/special-music/${id}`

function summary(origin: string, row: ScheduleRow): BotScheduleSummary {
  return {
    id: row.id,
    label: row.scopeLabel,
    from: row.scopeStart!,
    to: row.scopeEnd!,
    final: row.status === 'final',
    link: scheduleLink(origin, row.id),
  }
}

function specialMusicSchedules(): ScheduleRow[] {
  return db
    .select()
    .from(schema.schedules)
    .where(and(eq(schema.schedules.scheduleType, 'special_music'), eq(schema.schedules.scopeKind, 'date_range')))
    .orderBy(asc(schema.schedules.scopeStart))
    .all()
    .filter((s) => s.scopeStart && s.scopeEnd)
}

/** Every Special Music Schedule, oldest first. */
export function listSchedulesForBot(origin: string): {schedules: BotScheduleSummary[]} {
  return {schedules: specialMusicSchedules().map((s) => summary(origin, s))}
}

/** A schedule by id, or by its label ("1st Quarter - 2027"): exact first, then a unique partial match. */
export function findSchedule(ref: number | string): ScheduleRow {
  const all = specialMusicSchedules()
  if (typeof ref === 'number') {
    const byId = all.find((s) => s.id === ref)
    if (!byId) throw notFound(`No Special Music Schedule with id ${ref}`)
    return byId
  }
  const wanted = ref.trim().toLowerCase()
  const exact = all.filter((s) => s.scopeLabel.trim().toLowerCase() === wanted)
  if (exact.length === 1) return exact[0]
  const partial = exact.length ? exact : all.filter((s) => s.scopeLabel.toLowerCase().includes(wanted))
  if (partial.length === 1) return partial[0]
  const names = (partial.length ? partial : all).map((s) => `“${s.scopeLabel}” (id ${s.id})`).join(', ')
  throw (partial.length ? badRequest : notFound)(
    `${partial.length ? 'More than one' : 'No'} Special Music Schedule matches “${ref}”. Schedules: ${names || 'none'}`,
  )
}

interface Service {
  id: number
  name: string
  time: string
}

function scheduleServices(): Service[] {
  const ids = specialMusicServiceTimeIds()
  if (!ids.length) return []
  return db
    .select({id: schema.serviceTimes.id, name: schema.serviceTimes.name, time: schema.serviceTimes.time})
    .from(schema.serviceTimes)
    .where(inArray(schema.serviceTimes.id, ids))
    .orderBy(asc(schema.serviceTimes.sortOrder), asc(schema.serviceTimes.time))
    .all()
}

/** A service by its name ("Sunday 11:00am"), or "AM"/"PM" when only one of the schedule's services fits. */
function findService(services: Service[], ref: string): Service {
  const wanted = ref.trim().toLowerCase()
  const exact = services.filter((s) => s.name.toLowerCase() === wanted)
  if (exact.length === 1) return exact[0]
  let matches = services.filter((s) => s.name.toLowerCase().includes(wanted))
  if (matches.length !== 1 && (wanted === 'am' || wanted === 'pm')) {
    matches = services.filter((s) => s.time < '12:00' === (wanted === 'am'))
  }
  if (matches.length === 1) return matches[0]
  throw badRequest(
    `${matches.length ? 'More than one' : 'No'} service on the schedule matches “${ref}”. ` +
      `Services: ${services.map((s) => `“${s.name}”`).join(', ')}`,
  )
}

function performersOf(
  ids: number[],
): Map<number, (PerformerRow & {firstName: string | null; lastName: string | null})[]> {
  const map = new Map<number, (PerformerRow & {firstName: string | null; lastName: string | null})[]>()
  if (!ids.length) return map
  const rows = db
    .select({
      specialMusicId: schema.specialMusicPerformers.specialMusicId,
      personId: schema.specialMusicPerformers.personId,
      ordering: schema.specialMusicPerformers.ordering,
      displayFirstNameOnly: schema.specialMusicPerformers.displayFirstNameOnly,
      displayName: schema.specialMusicPerformers.displayName,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
    })
    .from(schema.specialMusicPerformers)
    .innerJoin(schema.people, eq(schema.people.id, schema.specialMusicPerformers.personId))
    .where(inArray(schema.specialMusicPerformers.specialMusicId, ids))
    .orderBy(asc(schema.specialMusicPerformers.ordering))
    .all()
  for (const r of rows) map.set(r.specialMusicId, [...(map.get(r.specialMusicId) ?? []), r])
  return map
}

const fullName = (p: {firstName: string | null; lastName: string | null}) =>
  [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Unnamed'

function emptyCell(date: string, service: Service): BotCell {
  return {
    date,
    service: service.name,
    empty: true,
    specialId: null,
    kind: null,
    people: [],
    guests: [],
    song: null,
    occasion: null,
    notes: null,
    status: null,
  }
}

function toCell(row: SpecialRow, service: Service, performers: ReturnType<typeof performersOf>): BotCell {
  return {
    date: row.date,
    service: service.name,
    empty: false,
    specialId: row.id,
    kind: row.type,
    people: (performers.get(row.id) ?? []).map((p) => ({personId: p.personId, name: fullName(p)})),
    guests: parseGuests(row.guestPerformers),
    song: row.songTitle,
    occasion: row.occasion,
    notes: row.notes,
    status: row.status,
  }
}

function sundays(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = firstSundayOnOrAfter(from); d <= to; d = shiftDate(d, 7)) out.push(d)
  return out
}

function rowsIn(schedule: ScheduleRow, services: Service[]): SpecialRow[] {
  if (!services.length) return []
  return db
    .select()
    .from(schema.specialMusic)
    .where(
      and(
        between(schema.specialMusic.date, schedule.scopeStart!, schedule.scopeEnd!),
        inArray(
          schema.specialMusic.serviceTimeId,
          services.map((s) => s.id),
        ),
      ),
    )
    .orderBy(asc(schema.specialMusic.date), asc(schema.specialMusic.id))
    .all()
}

const doubleBookingWarning = (d: DoubleBooking) =>
  `Double Booking: ${d.personName} is in the nursery on ${d.date} (${d.serviceName}) and also singing then`

/** The schedule covering today, else the next one, else the latest. */
function currentSchedule(): ScheduleRow {
  const all = specialMusicSchedules()
  const today = localToday()
  const pick =
    all.find((s) => s.scopeStart! <= today && today <= s.scopeEnd!) ??
    all.find((s) => s.scopeStart! > today) ??
    all.at(-1)
  if (!pick) throw notFound('There are no Special Music Schedules yet')
  return pick
}

/**
 * Every cell of a schedule (each Sunday × each of its services, empty ones included) and its Double
 * Bookings. With no schedule named: the one covering today, else the next.
 */
export function getScheduleForBot(origin: string, ref?: number | string) {
  const schedule = ref === undefined ? currentSchedule() : findSchedule(ref)
  const services = scheduleServices()
  const rows = rowsIn(schedule, services)
  const performers = performersOf(rows.map((r) => r.id))
  const serviceById = new Map(services.map((s) => [s.id, s]))
  const cells: BotCell[] = []
  const dates = [...new Set([...sundays(schedule.scopeStart!, schedule.scopeEnd!), ...rows.map((r) => r.date)])].sort()
  for (const date of dates) {
    for (const service of services) {
      const here = rows.filter((r) => r.date === date && r.serviceTimeId === service.id)
      if (here.length) cells.push(...here.map((r) => toCell(r, serviceById.get(r.serviceTimeId!)!, performers)))
      else if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0) cells.push(emptyCell(date, service))
    }
  }
  return {
    schedule: summary(origin, schedule),
    services: services.map((s) => s.name),
    cells,
    warnings: findForSpecialMusic(rows.map((r) => r.id)).map(doubleBookingWarning),
  }
}

// ── Writes ───────────────────────────────────────────────────────────────────

export interface CellRef {
  date: string
  service: string
}

interface ResolvedCell {
  date: string
  service: Service
  row: SpecialRow | null
}

function resolveCell(schedule: ScheduleRow, services: Service[], ref: CellRef): ResolvedCell {
  const service = findService(services, ref.service)
  if (ref.date < schedule.scopeStart! || ref.date > schedule.scopeEnd!) {
    throw badRequest(`${ref.date} is outside “${schedule.scopeLabel}” (${schedule.scopeStart} to ${schedule.scopeEnd})`)
  }
  if (ref.date < localToday()) throw badRequest(`${ref.date} has passed; a Bot changes only today and later`)
  const rows = db
    .select()
    .from(schema.specialMusic)
    .where(and(eq(schema.specialMusic.date, ref.date), eq(schema.specialMusic.serviceTimeId, service.id)))
    .all()
  if (rows.length > 1) {
    throw badRequest(
      `${ref.date} (${service.name}) holds ${rows.length} Specials; change that cell in Central Flock instead`,
    )
  }
  if (!rows.length && new Date(`${ref.date}T00:00:00Z`).getUTCDay() !== 0) {
    throw badRequest(`${ref.date} is not a Sunday`)
  }
  return {date: ref.date, service, row: rows[0] ?? null}
}

const cellLabel = (c: {date: string; service: {name: string} | string}) => {
  const day = new Date(`${c.date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return `${day} (${typeof c.service === 'string' ? c.service : c.service.name})`
}

/** The cells as they are now. */
function snapshot(cells: ResolvedCell[]): BotCell[] {
  const rows = cells.map(
    (c) =>
      db
        .select()
        .from(schema.specialMusic)
        .where(and(eq(schema.specialMusic.date, c.date), eq(schema.specialMusic.serviceTimeId, c.service.id)))
        .get() ?? null,
  )
  const performers = performersOf(rows.flatMap((r) => (r ? [r.id] : [])))
  return cells.map((c, i) => (rows[i] ? toCell(rows[i], c.service, performers) : emptyCell(c.date, c.service)))
}

function affectedPeople(before: BotCell[], after: BotCell[]): BotAffectedPerson[] {
  const slots = (cells: BotCell[]) => {
    const map = new Map<number, {name: string; slots: string[]}>()
    for (const c of cells)
      for (const p of c.people) {
        const entry = map.get(p.personId) ?? {name: p.name, slots: []}
        entry.slots.push(cellLabel(c))
        map.set(p.personId, entry)
      }
    return map
  }
  const was = slots(before)
  const now = slots(after)
  const out: BotAffectedPerson[] = []
  for (const personId of new Set([...was.keys(), ...now.keys()])) {
    const a = was.get(personId)?.slots ?? []
    const b = now.get(personId)?.slots ?? []
    if (a.join('|') === b.join('|')) continue
    out.push({personId, name: (now.get(personId) ?? was.get(personId))!.name, was: a, now: b})
  }
  return out
}

function finish(origin: string, schedule: ScheduleRow, cells: ResolvedCell[], before: BotCell[]): BotSpecialMusicWrite {
  const after = snapshot(cells)
  const affected = affectedPeople(before, after)
  const ids = after.flatMap((c) => (c.specialId ? [c.specialId] : []))
  return {
    schedule: summary(origin, schedule),
    changes: before.map((b, i) => ({before: b, after: after[i]})),
    affected,
    warnings: findForSpecialMusic(ids).map(doubleBookingWarning),
    note:
      schedule.status === 'final' && affected.length
        ? 'This schedule is Final and stays Final. Re-send the Recipient Copies of the people in `affected` from the schedule link.'
        : null,
  }
}

// What a switch trades: everything a cell holds except its date, service and status.
const CONTENT_FIELDS = [
  'songTitle',
  'hymnId',
  'songArranger',
  'songWriter',
  'type',
  'occasion',
  'guestPerformers',
  'youtubeUrl',
  'sheetMusicPath',
  'notes',
] as const satisfies readonly (keyof SpecialRow)[]

const content = (row: SpecialRow) =>
  Object.fromEntries(CONTENT_FIELDS.map((f) => [f, row[f]])) as Pick<SpecialRow, (typeof CONTENT_FIELDS)[number]>

function setPerformers(specialId: number, performers: Omit<PerformerRow, 'specialMusicId'>[]) {
  db.delete(schema.specialMusicPerformers).where(eq(schema.specialMusicPerformers.specialMusicId, specialId)).run()
  if (performers.length) {
    db.insert(schema.specialMusicPerformers)
      .values(performers.map((p) => ({...p, specialMusicId: specialId})))
      .run()
  }
}

function rawPerformers(specialId: number): Omit<PerformerRow, 'specialMusicId'>[] {
  return db
    .select({
      personId: schema.specialMusicPerformers.personId,
      ordering: schema.specialMusicPerformers.ordering,
      displayFirstNameOnly: schema.specialMusicPerformers.displayFirstNameOnly,
      displayName: schema.specialMusicPerformers.displayName,
    })
    .from(schema.specialMusicPerformers)
    .where(eq(schema.specialMusicPerformers.specialMusicId, specialId))
    .all()
}

const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19)

/**
 * Switches two cells of a schedule: they trade kind, people, guests, song and the rest, while each
 * keeps its date and service. With one cell empty, the Special moves into it.
 */
export function switchCells(
  origin: string,
  input: {schedule: number | string; first: CellRef; second: CellRef},
): BotSpecialMusicWrite {
  const schedule = findSchedule(input.schedule)
  const services = scheduleServices()
  const a = resolveCell(schedule, services, input.first)
  const b = resolveCell(schedule, services, input.second)
  if (a.date === b.date && a.service.id === b.service.id) throw badRequest('Those are the same cell')
  if (!a.row && !b.row) throw badRequest(`${cellLabel(a)} and ${cellLabel(b)} are both empty`)
  const before = snapshot([a, b])
  recordSpecialChange(
    `Switched ${cellLabel(a)} and ${cellLabel(b)} on “${schedule.scopeLabel}”`,
    {ids: [a.row?.id, b.row?.id].filter((id): id is number => id != null)},
    () => {
      if (a.row && b.row) {
        const [ca, cb] = [content(a.row), content(b.row)]
        const [pa, pb] = [rawPerformers(a.row.id), rawPerformers(b.row.id)]
        db.update(schema.specialMusic)
          .set({...cb, updatedAt: now()})
          .where(eq(schema.specialMusic.id, a.row.id))
          .run()
        db.update(schema.specialMusic)
          .set({...ca, updatedAt: now()})
          .where(eq(schema.specialMusic.id, b.row.id))
          .run()
        setPerformers(a.row.id, pb)
        setPerformers(b.row.id, pa)
      } else {
        // One side is empty: the Special moves there. Both cells are today or later, so it will perform.
        const [from, to] = a.row ? [a, b] : [b, a]
        db.update(schema.specialMusic)
          .set({date: to.date, serviceTimeId: to.service.id, status: 'will_perform', updatedAt: now()})
          .where(eq(schema.specialMusic.id, from.row!.id))
          .run()
      }
    },
  )
  return finish(origin, schedule, [a, b], before)
}

/** A person by id, or by name: "First Last" exactly, else a unique first name or full-name match. */
function resolvePerson(ref: number | string): number {
  if (typeof ref === 'number') {
    const found = db.select({id: schema.people.id}).from(schema.people).where(eq(schema.people.id, ref)).get()
    if (!found) throw notFound(`No person with id ${ref}`)
    return found.id
  }
  const wanted = ref.trim().toLowerCase().replace(/\s+/g, ' ')
  const people = db
    .select({id: schema.people.id, firstName: schema.people.firstName, lastName: schema.people.lastName})
    .from(schema.people)
    .all()
  const exact = people.filter((p) => fullName(p).toLowerCase() === wanted)
  const matches = exact.length
    ? exact
    : people.filter((p) => (p.firstName ?? '').toLowerCase() === wanted || fullName(p).toLowerCase().includes(wanted))
  if (matches.length === 1) return matches[0].id
  if (!matches.length) throw notFound(`No person matches “${ref}”`)
  const listed = matches
    .slice(0, 10)
    .map((p) => `${fullName(p)} (id ${p.id})`)
    .join(', ')
  throw badRequest(`More than one person matches “${ref}”: ${listed}. Pass the id instead.`)
}

function guessKind(count: number): SpecialType {
  return count <= 1 ? 'solo' : count === 2 ? 'duet' : count === 3 ? 'trio' : 'group'
}

export interface ReplaceInput {
  schedule: number | string
  cell: CellRef
  /** People by id or name; replaces the cell's people. */
  people?: (number | string)[]
  /** Guest names (not in Central Flock); replaces the cell's guests. */
  guests?: string[]
  /** The song; null clears it. A new song drops the old one's hymn, writer, arranger, video and sheet. */
  song?: string | null
  kind?: SpecialType
  notes?: string | null
}

/**
 * Replaces what one cell holds; anything left out stays. An empty cell gets a new Special. Changing
 * people or guests without a kind re-guesses solo/duet/trio/group from the count (instrumental and
 * other stay).
 */
export function replaceCell(origin: string, input: ReplaceInput): BotSpecialMusicWrite {
  const schedule = findSchedule(input.schedule)
  const services = scheduleServices()
  const cell = resolveCell(schedule, services, input.cell)
  if (input.kind !== undefined && !KINDS.includes(input.kind))
    throw badRequest(`kind must be one of ${KINDS.join(', ')}`)
  const personIds = input.people ? [...new Set(input.people.map(resolvePerson))] : undefined
  const guests = input.guests?.map((g) => g.trim()).filter(Boolean)
  const before = snapshot([cell])
  const current = before[0]

  const count = (personIds ?? current.people.map((p) => p.personId)).length + (guests ?? current.guests).length
  if (!cell.row && count === 0) throw badRequest(`${cellLabel(cell)} is empty: name the people or guests singing`)
  const kind =
    input.kind ??
    (personIds || guests
      ? !current.kind || COUNTED_KINDS.includes(current.kind)
        ? guessKind(count)
        : current.kind
      : (current.kind ?? guessKind(count)))

  const fields: Partial<typeof schema.specialMusic.$inferInsert> = {type: kind}
  if (guests) fields.guestPerformers = JSON.stringify(guests)
  if (input.notes !== undefined) fields.notes = input.notes?.trim() || null
  if (input.song !== undefined) {
    const song = input.song?.trim() || null
    if (song !== (cell.row?.songTitle ?? null)) {
      Object.assign(fields, {
        songTitle: song,
        hymnId: null,
        songArranger: null,
        songWriter: null,
        youtubeUrl: null,
        sheetMusicPath: null,
      })
    }
  }

  const description = cell.row ? `Replaced ${cellLabel(cell)}` : `Filled ${cellLabel(cell)}`
  recordSpecialChange(
    `${description} on “${schedule.scopeLabel}”`,
    {ids: cell.row ? [cell.row.id] : [], created: (id: number | null) => (id == null ? [] : [id])},
    () => {
      let id = cell.row?.id ?? null
      if (id == null) {
        id = db
          .insert(schema.specialMusic)
          .values({
            date: cell.date,
            serviceTimeId: cell.service.id,
            type: kind,
            status: 'will_perform',
            guestPerformers: '[]',
            ...fields,
          })
          .returning({id: schema.specialMusic.id})
          .get().id
      } else {
        db.update(schema.specialMusic)
          .set({...fields, updatedAt: now()})
          .where(eq(schema.specialMusic.id, id))
          .run()
      }
      if (personIds) {
        const keep = new Map(rawPerformers(id).map((p) => [p.personId, p]))
        setPerformers(
          id,
          personIds.map((personId, ordering) => ({
            personId,
            ordering,
            displayFirstNameOnly: keep.get(personId)?.displayFirstNameOnly ?? null,
            displayName: keep.get(personId)?.displayName ?? null,
          })),
        )
      }
      return id
    },
  )
  return finish(origin, schedule, [cell], before)
}
