import {
  addRsvpEntriesFn,
  bulkUpdateRsvpEntriesFn,
  checkMissingRsvpEntriesFn,
  createRsvpListFn,
  deleteRsvpEntryFn,
  deleteRsvpListFn,
  getRsvpCalendarEventsFn,
  getRsvpListContextFn,
  getRsvpListFn,
  getRsvpListsFn,
  getRsvpNonEntriesFn,
  mergeRsvpListsFn,
  previewRsvpMergeFn,
  updateRsvpEntryFn,
  updateRsvpListFn,
} from '@/lib/server-fns/rsvp.functions'

export type RsvpStatus = 'yes' | 'no' | 'maybe' | 'no_response'

export interface RsvpCounts {
  yes: number
  no: number
  maybe: number
  no_response: number
  total: number
  expectedAttendees: number
}

export interface RsvpListSummary {
  id: number
  name: string
  calendarEventUid: string | null
  standaloneTitle: string | null
  standaloneDate: string | null
  standaloneTime: string | null
  standaloneEndTime: string | null
  createdAt: string
  updatedAt: string
  calendarEventTitle: string | null
  calendarEventStartDate: string | null
  calendarEventEndDate: string | null
  calendarEventLocation: string | null
  effectiveDate: string | null
  counts: RsvpCounts
}

export interface RsvpEntry {
  id: number
  rsvpListId: number
  personId: number
  status: RsvpStatus
  headcount: number | null
  note: string | null
  respondedAt: string | null
  publicToken: string | null
  createdAt: string
  updatedAt: string
  firstName: string | null
  lastName: string | null
  phoneNumber: string | null
  phoneDisplay: string | null
}

export interface RsvpListDetail extends Omit<RsvpListSummary, 'counts'> {
  entries: RsvpEntry[]
  counts: RsvpCounts
  rsvpPublicUrlBase: string
}

export interface RsvpCalendarEvent {
  id: number
  eventUid: string
  title: string
  startDate: string
  endDate: string
  allDay: boolean
  location: string | null
  calendarName: string
}

export interface CreateRsvpListBody {
  name: string
  calendarEventUid?: string | null
  standaloneTitle?: string | null
  standaloneDate?: string | null
  standaloneTime?: string | null
  standaloneEndTime?: string | null
  seedGroupIds?: number[]
  seedPersonIds?: number[]
}

export interface UpdateRsvpListBody {
  name?: string
  calendarEventUid?: string | null
  standaloneTitle?: string | null
  standaloneDate?: string | null
  standaloneTime?: string | null
  standaloneEndTime?: string | null
}

export interface UpdateRsvpEntryBody {
  status?: RsvpStatus
  headcount?: number | null
  note?: string | null
}

export function fetchRsvpLists(includeArchived: boolean): Promise<RsvpListSummary[]> {
  return getRsvpListsFn({data: {archived: includeArchived ? 'true' : 'false'}}) as Promise<RsvpListSummary[]>
}

export function fetchRsvpList(id: number): Promise<RsvpListDetail> {
  return getRsvpListFn({data: {id}}) as Promise<RsvpListDetail>
}

// Returns the list row (no counts or calendar event fields), as POST /api/rsvp/lists answered.
export function createRsvpList(body: CreateRsvpListBody): Promise<RsvpListSummary> {
  return createRsvpListFn({data: body}) as unknown as Promise<RsvpListSummary>
}

export function updateRsvpList(id: number, body: UpdateRsvpListBody): Promise<RsvpListSummary> {
  return updateRsvpListFn({data: {id, body}}) as unknown as Promise<RsvpListSummary>
}

export function deleteRsvpList(id: number): Promise<{success: true}> {
  return deleteRsvpListFn({data: {id}})
}

export function addRsvpEntries(listId: number, personIds: number[]): Promise<{added: number; alreadyOnList: number}> {
  return addRsvpEntriesFn({data: {id: listId, body: {personIds}}})
}

// Returns the entry row (no person fields), as PATCH /api/rsvp/entries/:id answered.
export function updateRsvpEntry(id: number, body: UpdateRsvpEntryBody): Promise<RsvpEntry> {
  return updateRsvpEntryFn({data: {id, body}}) as unknown as Promise<RsvpEntry>
}

export function bulkUpdateRsvpEntries(
  ids: number[],
  body: {status?: RsvpStatus; removeFromList?: boolean},
): Promise<{updated?: number; removed?: number}> {
  return bulkUpdateRsvpEntriesFn({data: {ids, ...body}})
}

export function deleteRsvpEntry(id: number): Promise<{success: true}> {
  return deleteRsvpEntryFn({data: {id}})
}

export function fetchRsvpCalendarEvents(days = 120): Promise<RsvpCalendarEvent[]> {
  return getRsvpCalendarEventsFn({data: {days: String(days)}})
}

export interface NonEntryPerson {
  id: number
  firstName: string | null
  lastName: string | null
  phoneNumber: string | null
  phoneDisplay: string | null
}

export interface NonEntriesResponse {
  data: NonEntryPerson[]
  total: number
  page: number
  limit: number
}

export function fetchRsvpNonEntries(
  listId: number,
  params: {search?: string; page?: number; limit?: number} = {},
): Promise<NonEntriesResponse> {
  const qs = new URLSearchParams()
  if (params.search) qs.set('search', params.search)
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  return getRsvpNonEntriesFn({data: {id: listId, query: Object.fromEntries(qs)}}) as Promise<NonEntriesResponse>
}

export const STATUS_LABELS: Record<RsvpStatus, string> = {
  yes: 'Yes',
  no: 'No',
  maybe: 'Maybe',
  no_response: 'No Response',
}

export interface RsvpListContext {
  id: number
  name: string
  eventTitle: string
  eventDate: string | null
  eventTime: string | null
  eventEndTime: string | null
  firstEntryPublicToken: string | null
  rsvpPublicUrlBase: string
  missingEntryCount: number
}

export function fetchRsvpListContext(listId: number): Promise<RsvpListContext> {
  return getRsvpListContextFn({data: {id: listId}})
}

export interface MissingEntriesCheckResponse {
  missingPersonIds: number[]
}

export function checkMissingRsvpEntries(listId: number, personIds: number[]): Promise<MissingEntriesCheckResponse> {
  return checkMissingRsvpEntriesFn({data: {id: listId, body: {personIds}}})
}

export type MergeKeep = {kind: 'target'} | {kind: 'source'; sourceListId: number}

export interface MergeEntrySummary {
  entryId: number
  status: RsvpStatus
  headcount: number | null
  note: string | null
  respondedAt: string | null
}

export interface MergeSourceEntry extends MergeEntrySummary {
  sourceListId: number
  sourceListName: string
}

export interface MergeConflict {
  personId: number
  firstName: string | null
  lastName: string | null
  target: MergeEntrySummary | null
  sources: MergeSourceEntry[]
  defaultKeep: MergeKeep
}

export interface MergePreview {
  targetId: number
  targetName: string
  targetEventLabel: string
  sourceCount: number
  sourceNames: {id: number; name: string; entryCount: number}[]
  totalEntriesAfter: number
  conflicts: MergeConflict[]
  sourcesWithDifferentEvent: {
    sourceListId: number
    sourceListName: string
    sourceEventLabel: string
    sourceEntryCount: number
  }[]
  tokenLossDefault: number
}

export interface MergeResult {
  targetId: number
  entriesBefore: number
  entriesAfter: number
  conflictsResolved: {keepTarget: number; keepSource: number}
  sourcesDeleted: number
  tokensLost: number
}

export function previewMergeRsvpLists(targetId: number, sourceIds: number[]): Promise<MergePreview> {
  return previewRsvpMergeFn({data: {targetId, sourceIds}})
}

export function commitMergeRsvpLists(
  targetId: number,
  sourceIds: number[],
  resolutions: {personId: number; keep: MergeKeep}[],
): Promise<MergeResult> {
  return mergeRsvpListsFn({data: {targetId, sourceIds, resolutions}})
}
