import {format} from 'date-fns'
import {asc, desc, eq, inArray, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {BATCH_DEFAULTS} from '../lib/constants.js'
import {renderTemplate} from '../lib/format.js'
import {badRequest, notFound} from '../lib/http-error.js'
import {getDraftGroupIds, getGroupNames} from '../lib/route-helpers.js'
import {buildRsvpLinkMap, rsvpLinkFor} from './rsvp-link.js'

// Drafts. Served by the Drafts server functions (src/lib/server-fns/drafts.functions.ts).

export interface DraftInput {
  name?: string | null
  content?: string
  recipientMode?: 'group' | 'individual'
  groupIds?: number[]
  selectedIndividualIds?: string | null
  excludeIds?: string | null
  batchSize?: number
  batchDelayMs?: number
  scheduledAt?: string | null
  templateState?: string | null
  rsvpListId?: number | null
  fillAmericaWeekId?: number | null
}

const DRAFT_NOT_FOUND = 'Draft not found'

/** GET /api/drafts: drafts with recipient counts, group names and a rendered preview. */
export function listDrafts(search?: string) {
  const draftsList = db
    .select()
    .from(schema.drafts)
    .orderBy(
      sql`CASE WHEN ${schema.drafts.scheduledAt} IS NULL THEN 1 ELSE 0 END`,
      asc(schema.drafts.scheduledAt),
      desc(schema.drafts.updatedAt),
    )
    .all()

  let result = draftsList.map((draft) => {
    let recipientCount = 0
    let excludeCount = 0
    let extraNames: string[] = []
    if (draft.excludeIds) {
      try {
        excludeCount = JSON.parse(draft.excludeIds).length
      } catch {
        /* ignore */
      }
    }
    const groupIds = getDraftGroupIds(draft.id)
    const groupNames = getGroupNames(groupIds)
    if (groupIds.length > 0) {
      // Deduped union of members across all selected groups.
      const memberRows = db
        .selectDistinct({personId: schema.peopleGroups.personId})
        .from(schema.peopleGroups)
        .where(inArray(schema.peopleGroups.groupId, groupIds))
        .all()
      const groupMemberIds = memberRows.map((r) => r.personId)
      recipientCount = Math.max(0, groupMemberIds.length - excludeCount)
      // Add extra individuals not in any selected group
      if (draft.selectedIndividualIds) {
        try {
          const extraIds: number[] = JSON.parse(draft.selectedIndividualIds)
          const groupSet = new Set(groupMemberIds)
          const actualExtraIds = extraIds.filter((id) => !groupSet.has(id))
          recipientCount += actualExtraIds.length
          if (actualExtraIds.length > 0) {
            extraNames = db
              .select({firstName: schema.people.firstName, lastName: schema.people.lastName})
              .from(schema.people)
              .where(inArray(schema.people.id, actualExtraIds))
              .all()
              .map((p) => [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Unknown')
          }
        } catch {
          /* ignore */
        }
      }
    } else if (draft.selectedIndividualIds) {
      try {
        recipientCount = Math.max(0, JSON.parse(draft.selectedIndividualIds).length - excludeCount)
      } catch {
        /* ignore */
      }
    }
    // Compute rendered preview
    let renderedPreview: string | null = null
    if (draft.content) {
      // Resolve template variables
      const globals = db.select().from(schema.globalVariables).all()
      const varValues: Record<string, string> = Object.fromEntries(globals.map((g) => [g.name, g.value]))
      if (draft.templateState) {
        try {
          const ts = JSON.parse(draft.templateState) as {
            customVarValues?: Record<string, string>
            dateValues?: Record<string, string>
            dateFormats?: Record<string, string>
          }
          if (ts.customVarValues) Object.assign(varValues, ts.customVarValues)
          if (ts.dateValues && ts.dateFormats) {
            for (const [key, iso] of Object.entries(ts.dateValues)) {
              if (iso) {
                const fmt = ts.dateFormats[key] || 'MMMM d, yyyy'
                varValues[key] = format(new Date(iso), fmt)
              }
            }
          }
        } catch {
          /* ignore */
        }
      }
      // Get a sample recipient
      let samplePerson: {id: number; firstName: string | null; lastName: string | null} = {
        id: 0,
        firstName: null,
        lastName: null,
      }
      if (groupIds.length > 0) {
        const member = db
          .select({id: schema.people.id, firstName: schema.people.firstName, lastName: schema.people.lastName})
          .from(schema.peopleGroups)
          .innerJoin(schema.people, eq(schema.peopleGroups.personId, schema.people.id))
          .where(inArray(schema.peopleGroups.groupId, groupIds))
          .limit(1)
          .get()
        if (member) samplePerson = member
      } else if (draft.selectedIndividualIds) {
        try {
          const ids: number[] = JSON.parse(draft.selectedIndividualIds)
          if (ids.length > 0) {
            const person = db
              .select({id: schema.people.id, firstName: schema.people.firstName, lastName: schema.people.lastName})
              .from(schema.people)
              .where(eq(schema.people.id, ids[0]))
              .get()
            if (person) samplePerson = person
          }
        } catch {
          /* ignore */
        }
      }

      // Per-recipient RSVP link substitution for the preview only.
      const linkMap = draft.rsvpListId && samplePerson.id ? buildRsvpLinkMap(draft.rsvpListId, [samplePerson.id]) : null
      renderedPreview = renderTemplate(
        draft.content,
        samplePerson,
        varValues,
        linkMap ? rsvpLinkFor(samplePerson.id, linkMap) : undefined,
      )
    }

    return {...draft, groupIds, groupNames, recipientCount, renderedPreview, extraNames}
  })

  if (search) {
    const term = search.toLowerCase()
    result = result.filter(
      (draft) =>
        draft.content?.toLowerCase().includes(term) ||
        draft.name?.toLowerCase().includes(term) ||
        draft.groupNames.some((name) => name.toLowerCase().includes(term)),
    )
  }

  return result
}

/** GET /api/drafts/:id */
export function getDraft(id: number) {
  const draft = db.select().from(schema.drafts).where(eq(schema.drafts.id, id)).get()
  if (!draft) throw notFound(DRAFT_NOT_FOUND)

  const groupIds = getDraftGroupIds(draft.id)
  const groupNames = getGroupNames(groupIds)

  return {...draft, groupIds, groupNames}
}

/** POST /api/drafts */
export function createDraft(input: DraftInput) {
  const {
    name,
    content,
    recipientMode,
    groupIds,
    selectedIndividualIds,
    excludeIds,
    batchSize,
    batchDelayMs,
    scheduledAt,
    templateState,
    rsvpListId,
    fillAmericaWeekId,
  } = input

  const draft = db
    .insert(schema.drafts)
    .values({
      name: name || null,
      content: content || '',
      recipientMode: recipientMode || 'group',
      selectedIndividualIds: selectedIndividualIds || null,
      excludeIds: excludeIds || null,
      batchSize: batchSize ?? BATCH_DEFAULTS.batchSize,
      batchDelayMs: batchDelayMs ?? BATCH_DEFAULTS.batchDelayMs,
      scheduledAt: scheduledAt || null,
      templateState: templateState || null,
      rsvpListId: rsvpListId ?? null,
      fillAmericaWeekId: fillAmericaWeekId ?? null,
    })
    .returning()
    .get()

  if (groupIds && groupIds.length > 0) {
    db.insert(schema.draftGroups)
      .values(groupIds.map((gid) => ({draftId: draft.id, groupId: gid})))
      .run()
  }

  return draft
}

/** PUT /api/drafts/:id: replaces every field (and clears the Bot badge); groups only when `groupIds` is given. */
export function updateDraft(id: number, input: DraftInput) {
  const {
    name,
    content,
    recipientMode,
    groupIds,
    selectedIndividualIds,
    excludeIds,
    batchSize,
    batchDelayMs,
    scheduledAt,
    templateState,
    rsvpListId,
    fillAmericaWeekId,
  } = input

  const draft = db
    .update(schema.drafts)
    .set({
      name: name ?? null,
      content: content ?? '',
      recipientMode: recipientMode ?? 'group',
      selectedIndividualIds: selectedIndividualIds ?? null,
      excludeIds: excludeIds ?? null,
      batchSize: batchSize ?? BATCH_DEFAULTS.batchSize,
      batchDelayMs: batchDelayMs ?? BATCH_DEFAULTS.batchDelayMs,
      scheduledAt: scheduledAt ?? null,
      templateState: templateState ?? null,
      rsvpListId: rsvpListId ?? null,
      fillAmericaWeekId: fillAmericaWeekId ?? null,
      // Saved by you, so no longer "from <Bot>" (plans/central-flock-mcp.md decision 29).
      botName: null,
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.drafts.id, id))
    .returning()
    .get()

  if (!draft) throw notFound(DRAFT_NOT_FOUND)

  if (groupIds !== undefined) {
    db.delete(schema.draftGroups).where(eq(schema.draftGroups.draftId, id)).run()
    if (groupIds.length > 0) {
      db.insert(schema.draftGroups)
        .values(groupIds.map((gid) => ({draftId: id, groupId: gid})))
        .run()
    }
  }

  return draft
}

/** POST /api/drafts/:id/duplicate */
export function duplicateDraft(id: number) {
  const original = db.select().from(schema.drafts).where(eq(schema.drafts.id, id)).get()
  if (!original) throw notFound(DRAFT_NOT_FOUND)

  const copy = db
    .insert(schema.drafts)
    .values({
      name: original.name ? `${original.name} (copy)` : null,
      content: original.content,
      recipientMode: original.recipientMode,
      selectedIndividualIds: original.selectedIndividualIds,
      excludeIds: original.excludeIds,
      batchSize: original.batchSize,
      batchDelayMs: original.batchDelayMs,
      templateState: original.templateState,
      rsvpListId: original.rsvpListId,
      fillAmericaWeekId: original.fillAmericaWeekId,
    })
    .returning()
    .get()

  const originalGroupIds = getDraftGroupIds(original.id)
  if (originalGroupIds.length > 0) {
    db.insert(schema.draftGroups)
      .values(originalGroupIds.map((gid) => ({draftId: copy.id, groupId: gid})))
      .run()
  }

  return copy
}

/** POST /api/drafts/delete */
export function deleteDrafts(ids: number[] | undefined): {success: boolean; deleted: number} {
  if (!ids || ids.length === 0) throw badRequest('No draft IDs provided')
  for (const id of ids) {
    db.delete(schema.drafts).where(eq(schema.drafts.id, id)).run()
  }
  return {success: true, deleted: ids.length}
}
