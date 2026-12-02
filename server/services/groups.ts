import {and, eq, inArray, notInArray, sql} from 'drizzle-orm'

import {db, schema, sqlite} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {isUniqueConstraintError} from '../lib/route-helpers.js'
import {type CsvExport, buildPeopleCsv, groupNamesByPerson} from './people.js'

// Groups: list, detail, create/update/duplicate/delete, members and the CSV export. Served by
// server/routes/groups.ts (Express, the legacy entry) and, under TanStack Start, by the server
// functions in src/lib/server-fns/groups.functions.ts and the /api/groups/:id/export server route.
// Expected failures throw HttpError with the status and message /api answered with.

/** The query string GET /api/groups/:id/non-members read: every value a string, as Express parsed it. */
export interface NonMembersQuery {
  search?: string
  page?: string
  limit?: string
}

/** The body POST and PUT /api/groups read. Unchecked, as Express took it. */
export interface GroupInput {
  name?: string
  description?: string
}

/** GET /api/groups: every group by name, with its member count. */
export function listGroups() {
  const groupsList = db.select().from(schema.groups).orderBy(schema.groups.name).all()

  const counts = db
    .select({
      groupId: schema.peopleGroups.groupId,
      count: sql<number>`count(*)`,
    })
    .from(schema.peopleGroups)
    .groupBy(schema.peopleGroups.groupId)
    .all()

  const countMap = new Map(counts.map((c) => [c.groupId, c.count]))

  return groupsList.map((g) => ({
    ...g,
    memberCount: countMap.get(g.id) || 0,
  }))
}

function findGroup(id: number) {
  const group = db.select().from(schema.groups).where(eq(schema.groups.id, id)).get()
  if (!group) throw new HttpError(404, 'Group not found')
  return group
}

function groupMembers(groupId: number) {
  return db
    .select({
      id: schema.people.id,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
      phoneNumber: schema.people.phoneNumber,
      phoneDisplay: schema.people.phoneDisplay,
      status: schema.people.status,
    })
    .from(schema.peopleGroups)
    .innerJoin(schema.people, eq(schema.peopleGroups.personId, schema.people.id))
    .where(eq(schema.peopleGroups.groupId, groupId))
    .orderBy(schema.people.lastName, schema.people.firstName)
    .all()
}

/** The export's file name: the group's name with only letters, digits, `-`, `_` and spaces → `-`. */
export function groupExportFilename(groupName: string): string {
  const safeName = groupName.replace(/[^a-zA-Z0-9-_ ]/g, '').replace(/\s+/g, '-')
  return `${safeName}-export.csv`
}

/** GET /api/groups/:id/export: the group's members, with every group each is in. */
export function exportGroupCsv(id: number): CsvExport {
  const group = findGroup(id)
  const members = groupMembers(group.id)
  const csv = buildPeopleCsv(members, groupNamesByPerson(members.map((m) => m.id)))
  return {filename: groupExportFilename(group.name), csv}
}

/** GET /api/groups/:id: the group and its members by last name. */
export function getGroup(id: number) {
  const group = findGroup(id)
  return {...group, members: groupMembers(group.id)}
}

/** POST /api/groups. */
export function createGroup(body: GroupInput) {
  const {name, description} = body
  try {
    return db
      .insert(schema.groups)
      .values({
        // Unchecked, as Express took it: a missing name fails on the NOT NULL column.
        name: name as string,
        description: description || null,
      })
      .returning()
      .get()
  } catch (error: unknown) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'A group with this name already exists')
    }
    throw error
  }
}

/** PUT /api/groups/:id: changes only the fields the body has. */
export function updateGroup(id: number, body: GroupInput) {
  const {name, description} = body
  const result = db
    .update(schema.groups)
    .set({
      name: name ?? undefined,
      description: description ?? undefined,
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.groups.id, id))
    .returning()
    .get()

  if (!result) throw new HttpError(404, 'Group not found')
  return result
}

/** "<name> - Copy", or "<name> - Copy 2", 3, … when that name is taken. */
export function copyName(name: string, existingNames: Set<string>): string {
  let newName = `${name} - Copy`
  let suffix = 2
  while (existingNames.has(newName)) {
    newName = `${name} - Copy ${suffix++}`
  }
  return newName
}

/** POST /api/groups/:id/duplicate: a copy of the group with the same members. */
export function duplicateGroup(id: number) {
  const original = findGroup(id)

  const existingNames = new Set(
    db
      .select({name: schema.groups.name})
      .from(schema.groups)
      .all()
      .map((g) => g.name),
  )
  const newName = copyName(original.name, existingNames)

  const memberIds = db
    .select({personId: schema.peopleGroups.personId})
    .from(schema.peopleGroups)
    .where(eq(schema.peopleGroups.groupId, original.id))
    .all()
    .map((m) => m.personId)

  const copy = sqlite.transaction(() => {
    const inserted = db
      .insert(schema.groups)
      .values({
        name: newName,
        description: original.description,
      })
      .returning()
      .get()

    if (memberIds.length > 0) {
      db.insert(schema.peopleGroups)
        .values(memberIds.map((personId) => ({personId, groupId: inserted.id})))
        .run()
    }

    return inserted
  })()

  return {...copy, memberCount: memberIds.length}
}

/** DELETE /api/groups/:id (memberships go with it, by the foreign key's cascade). */
export function deleteGroup(id: number): {success: boolean} {
  const result = db.delete(schema.groups).where(eq(schema.groups.id, id)).returning().get()
  if (!result) throw new HttpError(404, 'Group not found')
  return {success: true}
}

/** POST /api/groups/:id/members: adds the people not already in it; everyone needs a phone number. */
export function addGroupMembers(groupId: number, personIds: number[]): {added: number; alreadyMembers: number} {
  findGroup(groupId)

  // Validate all people have phone numbers
  const peopleToAdd = db
    .select({id: schema.people.id, phoneNumber: schema.people.phoneNumber})
    .from(schema.people)
    .where(inArray(schema.people.id, personIds))
    .all()

  const phoneless = peopleToAdd.filter((p) => !p.phoneNumber)
  if (phoneless.length > 0) {
    throw new HttpError(400, 'Cannot add people without phone numbers to a group')
  }

  // Get existing memberships to avoid duplicates
  const existing = db
    .select({personId: schema.peopleGroups.personId})
    .from(schema.peopleGroups)
    .where(and(eq(schema.peopleGroups.groupId, groupId), inArray(schema.peopleGroups.personId, personIds)))
    .all()

  const existingIds = new Set(existing.map((e) => e.personId))
  const newIds = personIds.filter((id) => !existingIds.has(id))

  if (newIds.length > 0) {
    db.insert(schema.peopleGroups)
      .values(newIds.map((personId) => ({personId, groupId})))
      .run()
  }

  return {added: newIds.length, alreadyMembers: existingIds.size}
}

/** DELETE /api/groups/:id/members. */
export function removeGroupMembers(groupId: number, personIds: number[]): {success: boolean} {
  db.delete(schema.peopleGroups)
    .where(and(eq(schema.peopleGroups.groupId, groupId), inArray(schema.peopleGroups.personId, personIds)))
    .run()
  return {success: true}
}

/** GET /api/groups/:id/non-members: a page of people with a phone number who aren't in the group. */
export async function listNonMembers(groupId: number, query: NonMembersQuery) {
  const {search, page = '1', limit = '30'} = query
  const offset = (Number(page) - 1) * Number(limit)

  const memberIds = db
    .select({personId: schema.peopleGroups.personId})
    .from(schema.peopleGroups)
    .where(eq(schema.peopleGroups.groupId, groupId))

  const conditions = [notInArray(schema.people.id, memberIds), sql`${schema.people.phoneNumber} IS NOT NULL`]

  if (search && typeof search === 'string') {
    conditions.push(
      sql`(${schema.people.firstName} LIKE ${'%' + search + '%'} OR ${schema.people.lastName} LIKE ${'%' + search + '%'} OR ${schema.people.phoneDisplay} LIKE ${'%' + search + '%'} OR (COALESCE(${schema.people.firstName}, '') || ' ' || COALESCE(${schema.people.lastName}, '')) LIKE ${'%' + search + '%'})`,
    )
  }

  const where = and(...conditions)

  const [nonMembers, countResult] = await Promise.all([
    db
      .select()
      .from(schema.people)
      .where(where)
      .orderBy(schema.people.lastName, schema.people.firstName)
      .limit(Number(limit))
      .offset(offset),
    db
      .select({count: sql<number>`count(*)`})
      .from(schema.people)
      .where(where),
  ])

  return {
    data: nonMembers,
    total: countResult[0]?.count || 0,
    page: Number(page),
    limit: Number(limit),
  }
}
