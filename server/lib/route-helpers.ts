import {eq, inArray} from 'drizzle-orm'

import {db, schema} from '../db/index.js'

// Lookups the services share.

export function getGroupName(groupId: number): string | null {
  const group = db.select({name: schema.groups.name}).from(schema.groups).where(eq(schema.groups.id, groupId)).get()
  return group?.name || null
}

// Batched lookup that preserves input order and skips ids whose group has been deleted.
export function getGroupNames(ids: number[]): string[] {
  if (ids.length === 0) return []
  const rows = db
    .select({id: schema.groups.id, name: schema.groups.name})
    .from(schema.groups)
    .where(inArray(schema.groups.id, ids))
    .all()
  const map = new Map(rows.map((r) => [r.id, r.name]))
  return ids.map((id) => map.get(id)).filter((n): n is string => !!n)
}

export function getMessageGroupIds(messageId: number): number[] {
  return db
    .select({groupId: schema.messageGroups.groupId})
    .from(schema.messageGroups)
    .where(eq(schema.messageGroups.messageId, messageId))
    .all()
    .map((r) => r.groupId)
}

export function getDraftGroupIds(draftId: number): number[] {
  return db
    .select({groupId: schema.draftGroups.groupId})
    .from(schema.draftGroups)
    .where(eq(schema.draftGroups.draftId, draftId))
    .all()
    .map((r) => r.groupId)
}

export function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('UNIQUE constraint')
}
