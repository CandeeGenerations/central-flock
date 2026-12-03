import {and, asc, desc, eq, inArray, like, or, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {isUniqueConstraintError} from '../lib/route-helpers.js'
import {e164ToDisplay} from './csv-parser.js'

// People: list, detail, create/update/delete, status toggle, duplicates and the CSV export.
// Served by server/routes/people.ts (Express, the legacy entry) and, under TanStack Start, by the
// server functions in src/lib/server-fns/people.functions.ts and the /api/people/export server route.
// Expected failures throw HttpError with the status and message /api answered with.

type PersonRow = typeof schema.people.$inferSelect

/** The query string GET /api/people read: every value a string, as Express parsed it. */
export interface PeopleListQuery {
  search?: string
  status?: string
  groupId?: string
  isPreacher?: string
  page?: string
  limit?: string
  sort?: string
  sortDir?: string
}

/** Two phone numbers of the same length that differ in one or two digits. */
export function phonesAreSimilar(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let k = 0; k < a.length; k++) {
    if (a[k] !== b[k]) diff++
    if (diff > 2) break
  }
  return diff > 0 && diff <= 2
}

/** Groups people whose phone numbers are similar (transitively), in first-seen order. */
export function clusterSimilarPhones<P extends {id: number; phoneNumber: string | null}>(people: P[]): P[][] {
  const phoneClusters: Map<number, Set<number>> = new Map()
  const personById = new Map(people.map((p) => [p.id, p]))

  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i].phoneNumber
      const b = people[j].phoneNumber
      if (!a || !b) continue
      if (!phonesAreSimilar(a, b)) continue
      // Merge into clusters using union-find style
      const idA = people[i].id
      const idB = people[j].id
      const clusterA = phoneClusters.get(idA)
      const clusterB = phoneClusters.get(idB)
      if (clusterA && clusterB) {
        // Merge B into A
        for (const id of clusterB) {
          clusterA.add(id)
          phoneClusters.set(id, clusterA)
        }
      } else if (clusterA) {
        clusterA.add(idB)
        phoneClusters.set(idB, clusterA)
      } else if (clusterB) {
        clusterB.add(idA)
        phoneClusters.set(idA, clusterB)
      } else {
        const cluster = new Set([idA, idB])
        phoneClusters.set(idA, cluster)
        phoneClusters.set(idB, cluster)
      }
    }
  }

  // Dedupe clusters
  const seenClusters = new Set<Set<number>>()
  const clusters: P[][] = []
  for (const cluster of phoneClusters.values()) {
    if (seenClusters.has(cluster)) continue
    seenClusters.add(cluster)
    clusters.push([...cluster].map((id) => personById.get(id)!))
  }
  return clusters
}

/** GET /api/people/duplicates: people sharing a name, and people with similar phone numbers. */
export function findDuplicatePeople() {
  // Name duplicates: group by lowercase (firstName, lastName) where both non-null
  const namePairs = db
    .select({
      firstName: sql<string>`LOWER(${schema.people.firstName})`,
      lastName: sql<string>`LOWER(${schema.people.lastName})`,
      count: sql<number>`count(*)`,
    })
    .from(schema.people)
    .where(and(sql`${schema.people.firstName} IS NOT NULL`, sql`${schema.people.lastName} IS NOT NULL`))
    .groupBy(sql`LOWER(${schema.people.firstName})`, sql`LOWER(${schema.people.lastName})`)
    .having(sql`count(*) > 1`)
    .all()

  const nameDuplicates: {name: string; people: PersonRow[]}[] = []
  for (const pair of namePairs) {
    const people = db
      .select()
      .from(schema.people)
      .where(
        and(
          sql`LOWER(${schema.people.firstName}) = ${pair.firstName}`,
          sql`LOWER(${schema.people.lastName}) = ${pair.lastName}`,
        ),
      )
      .all()
    const displayName =
      people[0].firstName && people[0].lastName
        ? `${people[0].firstName} ${people[0].lastName}`
        : pair.firstName + ' ' + pair.lastName
    nameDuplicates.push({name: displayName, people})
  }

  // Similar phones: fetch all, pairwise compare
  const allPeople = db.select().from(schema.people).all()
  const phoneDuplicates = clusterSimilarPhones(allPeople).map((people) => ({people}))

  return {nameDuplicates, phoneDuplicates}
}

function escapeCSV(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export interface CsvPerson {
  id: number
  firstName: string | null
  lastName: string | null
  phoneNumber: string | null
  phoneDisplay: string | null
  status: string
}

/** The people CSV both exports send: one row per person, with the names of every group they are in. */
export function buildPeopleCsv(people: CsvPerson[], groupNamesByPerson: Map<number, string[]>): string {
  const rows = ['First Name,Last Name,Phone Number,Status,Groups']
  for (const p of people) {
    const phone = p.phoneDisplay || p.phoneNumber || ''
    const groups = (groupNamesByPerson.get(p.id) || []).join(', ')
    rows.push([p.firstName || '', p.lastName || '', phone, p.status, groups].map((v) => escapeCSV(v)).join(','))
  }
  return rows.join('\n')
}

/** Every group name each of these people belongs to. */
export function groupNamesByPerson(personIds: number[]): Map<number, string[]> {
  const memberships =
    personIds.length > 0
      ? db
          .select({
            personId: schema.peopleGroups.personId,
            groupName: schema.groups.name,
          })
          .from(schema.peopleGroups)
          .innerJoin(schema.groups, eq(schema.peopleGroups.groupId, schema.groups.id))
          .where(inArray(schema.peopleGroups.personId, personIds))
          .all()
      : []

  const membershipMap = new Map<number, string[]>()
  for (const m of memberships) {
    if (!membershipMap.has(m.personId)) membershipMap.set(m.personId, [])
    membershipMap.get(m.personId)!.push(m.groupName)
  }
  return membershipMap
}

/** A CSV download: the file's name and its text. */
export interface CsvExport {
  filename: string
  csv: string
}

/** GET /api/people/export: everyone, by first name. */
export function exportPeopleCsv(): CsvExport {
  const peopleList = db.select().from(schema.people).orderBy(asc(schema.people.firstName)).all()
  const csv = buildPeopleCsv(peopleList, groupNamesByPerson(peopleList.map((p) => p.id)))
  return {filename: 'people-export.csv', csv}
}

/** GET /api/people: a page of people, with their groups, filtered and sorted as the query asks. */
export async function listPeople(query: PeopleListQuery) {
  const {search, status, groupId, isPreacher, page = '1', limit = '50', sort = 'createdAt', sortDir = 'desc'} = query
  const offset = (Number(page) - 1) * Number(limit)

  const conditions = []

  if (search && typeof search === 'string') {
    conditions.push(
      or(
        like(schema.people.firstName, `%${search}%`),
        like(schema.people.lastName, `%${search}%`),
        like(schema.people.phoneNumber, `%${search}%`),
        like(schema.people.phoneDisplay, `%${search}%`),
        sql`(COALESCE(${schema.people.firstName}, '') || ' ' || COALESCE(${schema.people.lastName}, '')) LIKE ${'%' + search + '%'}`,
      ),
    )
  }

  if (status && typeof status === 'string') {
    conditions.push(eq(schema.people.status, status as 'active' | 'inactive' | 'do_not_contact'))
  }

  if (groupId && typeof groupId === 'string') {
    const memberIds = db
      .select({personId: schema.peopleGroups.personId})
      .from(schema.peopleGroups)
      .where(eq(schema.peopleGroups.groupId, Number(groupId)))
    conditions.push(inArray(schema.people.id, memberIds))
  }

  if (isPreacher === '1' || isPreacher === 'true') {
    conditions.push(eq(schema.people.isPreacher, true))
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined

  const [peopleList, countResult] = await Promise.all([
    db
      .select()
      .from(schema.people)
      .where(where)
      .limit(Number(limit))
      .offset(offset)
      .orderBy(
        ...((): ReturnType<typeof desc>[] => {
          const dir = sortDir === 'asc' ? asc : desc
          switch (sort) {
            case 'firstName':
              return [dir(schema.people.firstName)]
            case 'lastName':
              return [dir(schema.people.lastName)]
            case 'createdAt':
              return [dir(schema.people.createdAt)]
            default:
              return [dir(schema.people.createdAt)]
          }
        })(),
      ),
    db
      .select({count: sql<number>`count(*)`})
      .from(schema.people)
      .where(where),
  ])

  // Get group memberships for all returned people
  const peopleIds = peopleList.map((p) => p.id)
  const memberships =
    peopleIds.length > 0
      ? db
          .select({
            personId: schema.peopleGroups.personId,
            groupId: schema.peopleGroups.groupId,
            groupName: schema.groups.name,
          })
          .from(schema.peopleGroups)
          .innerJoin(schema.groups, eq(schema.peopleGroups.groupId, schema.groups.id))
          .where(inArray(schema.peopleGroups.personId, peopleIds))
          .all()
      : []

  const membershipMap = new Map<number, {id: number; name: string}[]>()
  for (const m of memberships) {
    if (!membershipMap.has(m.personId)) membershipMap.set(m.personId, [])
    membershipMap.get(m.personId)!.push({id: m.groupId, name: m.groupName})
  }

  const result = peopleList.map((p) => ({
    ...p,
    groups: membershipMap.get(p.id) || [],
  }))

  return {
    data: result,
    total: countResult[0].count,
    page: Number(page),
    limit: Number(limit),
  }
}

/** GET /api/people/:id: the person and their groups. */
export function getPerson(id: number) {
  const person = db.select().from(schema.people).where(eq(schema.people.id, id)).get()
  if (!person) throw new HttpError(404, 'Person not found')

  const groups = db
    .select({
      id: schema.groups.id,
      name: schema.groups.name,
    })
    .from(schema.peopleGroups)
    .innerJoin(schema.groups, eq(schema.peopleGroups.groupId, schema.groups.id))
    .where(eq(schema.peopleGroups.personId, person.id))
    .all()

  return {...person, groups}
}

const MAX_DAYS: Record<number, number> = {
  1: 31,
  2: 29,
  3: 31,
  4: 30,
  5: 31,
  6: 30,
  7: 31,
  8: 31,
  9: 30,
  10: 31,
  11: 30,
  12: 31,
}

/** The message for an invalid birthday or anniversary (month and day both or neither), or null. */
export function validateMonthDay(month: number | null, day: number | null, label: string): string | null {
  if (month != null && day == null) return `${label} day is required when month is set`
  if (day != null && month == null) return `${label} month is required when day is set`
  if (month != null && (month < 1 || month > 12)) return `${label} month must be 1-12`
  if (day != null && month != null) {
    if (day < 1 || day > MAX_DAYS[month]) {
      return `${label} day must be 1-${MAX_DAYS[month]} for month ${month}`
    }
  }
  return null
}

/**
 * The body POST and PUT /api/people read. Unchecked, as Express took it: fields of the wrong type
 * reach the database as they did there.
 */
export type PersonInput = Record<string, any>

/** POST /api/people: the new person, added to the groups asked for when they have a phone number. */
export function createPerson(body: PersonInput) {
  const {
    firstName,
    lastName,
    phoneNumber,
    phoneDisplay,
    status,
    notes,
    birthMonth,
    birthDay,
    birthYear,
    anniversaryMonth,
    anniversaryDay,
    anniversaryYear,
    groupIds,
  } = body

  const bdayError = validateMonthDay(birthMonth ?? null, birthDay ?? null, 'Birth')
  if (bdayError) throw new HttpError(400, bdayError)

  const annivError = validateMonthDay(anniversaryMonth ?? null, anniversaryDay ?? null, 'Anniversary')
  if (annivError) throw new HttpError(400, annivError)

  try {
    const result = db
      .insert(schema.people)
      .values({
        firstName: firstName || null,
        lastName: lastName || null,
        phoneNumber: phoneNumber || null,
        phoneDisplay: phoneNumber ? phoneDisplay || e164ToDisplay(phoneNumber) : null,
        status: status || 'active',
        notes: notes || null,
        birthMonth: birthMonth ?? null,
        birthDay: birthDay ?? null,
        birthYear: birthYear ?? null,
        anniversaryMonth: anniversaryMonth ?? null,
        anniversaryDay: anniversaryDay ?? null,
        anniversaryYear: anniversaryYear ?? null,
      })
      .returning()
      .get()

    // Add to groups if specified
    const groups: {id: number; name: string}[] = []
    if (Array.isArray(groupIds) && groupIds.length > 0 && result.phoneNumber) {
      const validGroups = db
        .select({id: schema.groups.id, name: schema.groups.name})
        .from(schema.groups)
        .where(inArray(schema.groups.id, groupIds))
        .all()
      for (const g of validGroups) {
        db.insert(schema.peopleGroups).values({personId: result.id, groupId: g.id}).run()
        groups.push(g)
      }
    }

    return {...result, groups}
  } catch (error: unknown) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'A person with this phone number already exists')
    }
    throw error
  }
}

/** PUT /api/people/:id: changes only the fields the body has. */
export function updatePerson(id: number, body: PersonInput) {
  const {
    firstName,
    lastName,
    phoneNumber,
    phoneDisplay,
    status,
    notes,
    birthMonth,
    birthDay,
    birthYear,
    anniversaryMonth,
    anniversaryDay,
    anniversaryYear,
    displayFirstNameOnly,
    isHispanic,
    isPreacher: isPreacherBody,
  } = body

  if (birthMonth !== undefined || birthDay !== undefined) {
    const bdayError = validateMonthDay(birthMonth ?? null, birthDay ?? null, 'Birth')
    if (bdayError) throw new HttpError(400, bdayError)
  }

  if (anniversaryMonth !== undefined || anniversaryDay !== undefined) {
    const annivError = validateMonthDay(anniversaryMonth ?? null, anniversaryDay ?? null, 'Anniversary')
    if (annivError) throw new HttpError(400, annivError)
  }

  const result = db
    .update(schema.people)
    .set({
      firstName: firstName ?? undefined,
      lastName: lastName ?? undefined,
      phoneNumber: phoneNumber !== undefined ? phoneNumber || null : undefined,
      phoneDisplay: phoneDisplay ?? undefined,
      status: status ?? undefined,
      notes: notes ?? undefined,
      birthMonth: birthMonth !== undefined ? (birthMonth ?? null) : undefined,
      birthDay: birthDay !== undefined ? (birthDay ?? null) : undefined,
      birthYear: birthYear !== undefined ? (birthYear ?? null) : undefined,
      anniversaryMonth: anniversaryMonth !== undefined ? (anniversaryMonth ?? null) : undefined,
      anniversaryDay: anniversaryDay !== undefined ? (anniversaryDay ?? null) : undefined,
      anniversaryYear: anniversaryYear !== undefined ? (anniversaryYear ?? null) : undefined,
      displayFirstNameOnly: typeof displayFirstNameOnly === 'boolean' ? displayFirstNameOnly : undefined,
      isHispanic: typeof isHispanic === 'boolean' ? isHispanic : undefined,
      isPreacher: typeof isPreacherBody === 'boolean' ? isPreacherBody : undefined,
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.people.id, id))
    .returning()
    .get()

  if (!result) throw new HttpError(404, 'Person not found')
  return result
}

/** DELETE /api/people/:id: the person, their group memberships and their message recipient rows. */
export function deletePerson(id: number): {success: boolean} {
  // Remove related records first
  db.delete(schema.peopleGroups).where(eq(schema.peopleGroups.personId, id)).run()
  db.delete(schema.messageRecipients).where(eq(schema.messageRecipients.personId, id)).run()

  const result = db.delete(schema.people).where(eq(schema.people.id, id)).returning().get()
  if (!result) throw new HttpError(404, 'Person not found')
  return {success: true}
}

/** The status a toggle moves to: active ↔ inactive; do-not-contact stays as it is. */
export function toggledStatus(status: PersonRow['status']): PersonRow['status'] {
  return status === 'active' ? 'inactive' : status === 'inactive' ? 'active' : status
}

/** PATCH /api/people/:id/status. */
export function togglePersonStatus(id: number) {
  const person = db.select().from(schema.people).where(eq(schema.people.id, id)).get()
  if (!person) throw new HttpError(404, 'Person not found')
  return db
    .update(schema.people)
    .set({status: toggledStatus(person.status), updatedAt: sql`datetime('now')`})
    .where(eq(schema.people.id, id))
    .returning()
    .get()!
}
