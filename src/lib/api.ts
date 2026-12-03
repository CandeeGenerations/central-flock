import type {RepeatRule} from '@/lib/repeat-rules'
import {saveExportedFile} from '@/lib/save-exported-file'
import {isGatewayStatus, viaServerFn} from '@/lib/server-fn'
import {
  applyCalendarPrintDayOverrideFn,
  createCalendarPrintEventFn,
  deleteCalendarPrintDayOverrideFn,
  deleteCalendarPrintEventFn,
  getCalendarPrintDefaultScheduleFn,
  getCalendarPrintHistoryFn,
  getCalendarPrintPageFn,
  getYearCopyPreviewFn,
  redoCalendarPrintFn,
  restoreCalendarPrintFn,
  runYearCopyFn,
  undoCalendarPrintFn,
  updateCalendarPrintDefaultScheduleFn,
  updateCalendarPrintEventFn,
  updateCalendarPrintPageFn,
  upsertCalendarPrintDayOverrideFn,
} from '@/lib/server-fns/calendar-print.functions'
import {getAvailableCalendarsFn, getCalendarEventsFn, syncCalendarFn} from '@/lib/server-fns/calendar.functions'
import {
  checkConnectionFn,
  disconnectConnectionFn,
  getConnectionsFn,
  startConnectionFn,
} from '@/lib/server-fns/connections.functions'
import {
  createMacContactFn,
  createMacContactsFn,
  dismissContactsFn,
  getDismissedContactsFn,
  getMacContactsFn,
  importMacContactsFn,
  undismissContactFn,
} from '@/lib/server-fns/contacts.functions'
import {
  createDraftFn,
  deleteDraftsFn,
  duplicateDraftFn,
  getDraftFn,
  getDraftsFn,
  updateDraftFn,
} from '@/lib/server-fns/drafts.functions'
import {
  approveEventsStoryRunFn,
  discardEventsStoryRunFn,
  draftEventsStoryRunFn,
  getEventsStoryDayFn,
  getEventsStoryRunFn,
  getEventsStoryRunsFn,
  getEventsStoryWeeksFn,
  getOpenEventsStoryRunFn,
  prepareEventsStoryFn,
  redraftEventsStoryRunFn,
  reopenEventsStoryRunFn,
  retryEventsStoryRunFn,
  saveEventsStoryRunFn,
  startEventsStoryRunFn,
} from '@/lib/server-fns/events-story.functions'
import {
  createGlobalVariableFn,
  deleteGlobalVariablesFn,
  getGlobalVariableFn,
  getGlobalVariablesFn,
  updateGlobalVariableFn,
} from '@/lib/server-fns/global-variables.functions'
import {
  addGroupMembersFn,
  createGroupFn,
  deleteGroupFn,
  duplicateGroupFn,
  getGroup,
  getGroups,
  getNonMembers,
  removeGroupMembersFn,
  updateGroupFn,
} from '@/lib/server-fns/groups.functions'
import {getHome} from '@/lib/server-fns/home.functions'
import {executeImportFn, previewImportFn} from '@/lib/server-fns/import.functions'
import {
  cancelMessageFn,
  deleteMessagesFn,
  duplicateMessageFn,
  getMessageFn,
  getMessageStatusFn,
  getMessagesFn,
  resendFailedMessageFn,
  resumeMessageFn,
  sendMessageFn,
  sendMessageNowFn,
  updateMessageFn,
} from '@/lib/server-fns/messages.functions'
import {
  createPersonFn,
  deletePersonFn,
  getDuplicatePeople,
  getPeople,
  getPerson,
  togglePersonStatusFn,
  updatePersonFn,
} from '@/lib/server-fns/people.functions'
import {
  addPrayerSheetEntryFn,
  addPrayerSheetSundayFn,
  createPrayerSheetEditionFn,
  deletePrayerSheetEditionFn,
  deletePrayerSheetEntryFn,
  deletePrayerSheetSundayFn,
  getPrayerSheetEditionFn,
  getPrayerSheetEditionYearsFn,
  getPrayerSheetEditionsFn,
  getPrayerSheetMinistryItemsFn,
  getPrayerSheetSettingsFn,
  importPrayerSheetPhotoFn,
  reorderPrayerSheetEntriesFn,
  reorderPrayerSheetSundaysFn,
  replacePrayerSheetMinistryItemsFn,
  updatePrayerSheetEditionFn,
  updatePrayerSheetEntryFn,
  updatePrayerSheetSettingsFn,
} from '@/lib/server-fns/prayer-sheet.functions'
import {getSettingsFn, testWebhookFn, updateSettingFn} from '@/lib/server-fns/settings.functions'
import {getStatsFn, getStatsOverTimeFn} from '@/lib/server-fns/stats.functions'
import {
  createTemplateFn,
  deleteTemplatesFn,
  duplicateTemplateFn,
  getTemplateFn,
  getTemplatesFn,
  updateTemplateFn,
} from '@/lib/server-fns/templates.functions'

const BASE_URL = '/api'

// Read a response as JSON, but if the body isn't JSON (HTML error page, empty body,
// proxy/tunnel error) treat it as the server being unreachable. Prevents noisy
// "JSON.parse: unexpected character" / generic network errors in Sentry when the
// origin is down — surfaces a clear, single message instead.
async function readJson(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('Server unreachable')
  }
}

async function fetchOrUnreachable(input: RequestInfo, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init)
  } catch {
    throw new Error('Server unreachable')
  }
}

// Message for a 5xx response. Gateway errors, and any 5xx without a JSON `{error}` body (an HTML
// error page, a proxy error), mean the app wasn't reached, so they share one "Server unreachable"
// message and group together in Sentry. A 5xx the app answered itself with `{error: '...'}` keeps
// that message, so the page shows what actually failed.
async function serverErrorMessage(res: Response): Promise<string> {
  if (isGatewayStatus(res.status)) return 'Server unreachable'
  try {
    const body = JSON.parse(await res.text()) as {error?: unknown} | null
    if (body && typeof body.error === 'string' && body.error) return body.error
  } catch {
    // Not JSON: fall through.
  }
  return 'Server unreachable'
}

export async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetchOrUnreachable(`${BASE_URL}${url}`, {
    credentials: 'include',
    headers: {'Content-Type': 'application/json'},
    ...options,
  })
  if (res.status === 401 && !url.startsWith('/auth/')) {
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (res.status >= 500) {
    throw new Error(await serverErrorMessage(res))
  }
  if (!res.ok) {
    const body = (await readJson(res).catch(() => ({}))) as {error?: string}
    throw new Error(body.error || `Request failed: ${res.status}`)
  }
  return (await readJson(res)) as T
}

function buildQueryString(params?: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams(queryParams(params)).toString()
  return qs ? `?${qs}` : ''
}

// The query values a server function gets: what buildQueryString would put in the URL (strings, no
// empty or undefined values), so it reads them as the Express route read req.query.
function queryParams(params?: Record<string, string | number | undefined>): Record<string, string> {
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query[key] = String(value)
  }
  return query
}

// Auth
export interface AuthStatus {
  authRequired: boolean
  authenticated: boolean
}

export function login(password: string) {
  return request<{success: boolean}>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({password}),
  })
}

export function logout() {
  return request<{success: boolean}>('/auth/logout', {method: 'POST'})
}

export async function checkAuthStatus(): Promise<AuthStatus> {
  const res = await fetchOrUnreachable(`${BASE_URL}/auth/status`, {credentials: 'include'})
  if (res.status >= 500) throw new Error(await serverErrorMessage(res))
  return (await readJson(res)) as AuthStatus
}

// People
export interface Person {
  id: number
  firstName: string | null
  lastName: string | null
  phoneNumber: string | null
  phoneDisplay: string | null
  status: 'active' | 'inactive' | 'do_not_contact'
  birthMonth: number | null
  birthDay: number | null
  birthYear: number | null
  anniversaryMonth: number | null
  anniversaryDay: number | null
  anniversaryYear: number | null
  notes: string | null
  // When true, schedules render this person as just their first name
  // ("Madeline" instead of "Madeline Turner"). Per-cell override on the
  // Special Music schedule can flip this on or off for a specific cell.
  displayFirstNameOnly: boolean
  isHispanic: boolean
  isPreacher: boolean
  createdAt: string
  updatedAt: string
  groups?: {id: number; name: string}[]
}

export interface PeopleResponse {
  data: Person[]
  total: number
  page: number
  limit: number
}

export interface DuplicateResults {
  nameDuplicates: {name: string; people: Person[]}[]
  phoneDuplicates: {people: Person[]}[]
}

export function fetchDuplicates() {
  return viaServerFn<DuplicateResults>(
    () => getDuplicatePeople(),
    () => request<DuplicateResults>('/people/duplicates'),
  )
}

export function fetchPeople(params?: {
  search?: string
  status?: string
  groupId?: string
  isPreacher?: string
  page?: number
  limit?: number
  sort?: string
  sortDir?: string
}) {
  return viaServerFn<PeopleResponse>(
    () => getPeople({data: queryParams(params)}),
    () => request<PeopleResponse>(`/people${buildQueryString(params)}`),
  )
}

export function fetchPerson(id: number) {
  return viaServerFn<Person>(
    () => getPerson({data: {id}}),
    () => request<Person>(`/people/${id}`),
  )
}

export function createPerson(data: Partial<Person> & {groupIds?: number[]}) {
  return viaServerFn<Person>(
    () => createPersonFn({data}),
    () =>
      request<Person>('/people', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

export function updatePerson(id: number, data: Partial<Person>) {
  return viaServerFn<Person>(
    () => updatePersonFn({data: {id, body: data}}),
    () =>
      request<Person>(`/people/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function deletePerson(id: number) {
  return viaServerFn<unknown>(
    () => deletePersonFn({data: {id}}),
    () => request(`/people/${id}`, {method: 'DELETE'}),
  )
}

export function togglePersonStatus(id: number) {
  return viaServerFn<Person>(
    () => togglePersonStatusFn({data: {id}}),
    () => request<Person>(`/people/${id}/status`, {method: 'PATCH'}),
  )
}

export async function exportPeopleCSV() {
  const res = await fetch(`${BASE_URL}/people/export`, {credentials: 'include'})
  if (!res.ok) throw new Error('Export failed')
  await saveExportedFile(await res.blob(), 'people-export.csv', 'text/csv')
}

// Groups
export interface Group {
  id: number
  name: string
  description: string | null
  createdAt: string
  updatedAt: string
  memberCount?: number
}

export interface GroupWithMembers extends Group {
  members: Person[]
}

export function fetchGroups() {
  return viaServerFn<Group[]>(
    () => getGroups(),
    () => request<Group[]>('/groups'),
  )
}

export function fetchGroup(id: number) {
  return viaServerFn<GroupWithMembers>(
    // The members carry only the columns the list shows, as /api/groups/:id always sent them; the
    // client type has long claimed whole people, so this keeps it rather than change every caller.
    () => getGroup({data: {id}}) as Promise<GroupWithMembers>,
    () => request<GroupWithMembers>(`/groups/${id}`),
  )
}

export function createGroup(data: {name: string; description?: string}) {
  return viaServerFn<Group>(
    () => createGroupFn({data}),
    () => request<Group>('/groups', {method: 'POST', body: JSON.stringify(data)}),
  )
}

export function updateGroup(id: number, data: {name?: string; description?: string}) {
  return viaServerFn<Group>(
    () => updateGroupFn({data: {id, body: data}}),
    () =>
      request<Group>(`/groups/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function deleteGroup(id: number) {
  return viaServerFn<unknown>(
    () => deleteGroupFn({data: {id}}),
    () => request(`/groups/${id}`, {method: 'DELETE'}),
  )
}

export function duplicateGroup(id: number) {
  return viaServerFn<Group>(
    () => duplicateGroupFn({data: {id}}),
    () => request<Group>(`/groups/${id}/duplicate`, {method: 'POST'}),
  )
}

export function addGroupMembers(groupId: number, personIds: number[]) {
  return viaServerFn<unknown>(
    () => addGroupMembersFn({data: {id: groupId, personIds}}),
    () =>
      request(`/groups/${groupId}/members`, {
        method: 'POST',
        body: JSON.stringify({personIds}),
      }),
  )
}

export async function exportGroupCSV(groupId: number) {
  const res = await fetch(`${BASE_URL}/groups/${groupId}/export`, {credentials: 'include'})
  if (!res.ok) throw new Error('Export failed')
  const filename = res.headers.get('Content-Disposition')?.match(/filename="(.+)"/)?.[1] || 'group-export.csv'
  await saveExportedFile(await res.blob(), filename, 'text/csv')
}

export function removeGroupMembers(groupId: number, personIds: number[]) {
  return viaServerFn<unknown>(
    () => removeGroupMembersFn({data: {id: groupId, personIds}}),
    () =>
      request(`/groups/${groupId}/members`, {
        method: 'DELETE',
        body: JSON.stringify({personIds}),
      }),
  )
}

export interface NonMembersResponse {
  data: Person[]
  total: number
  page: number
  limit: number
}

export function fetchNonMembers(groupId: number, params?: {search?: string; page?: number; limit?: number}) {
  return viaServerFn<NonMembersResponse>(
    () => getNonMembers({data: {id: groupId, query: queryParams(params)}}),
    () => request<NonMembersResponse>(`/groups/${groupId}/non-members${buildQueryString(params)}`),
  )
}

// Messages
export interface Message {
  id: number
  content: string
  renderedPreview: string | null
  groupIds: number[]
  groupNames: string[]
  totalRecipients: number
  sentCount: number
  failedCount: number
  skippedCount: number
  status: 'pending' | 'scheduled' | 'past_due' | 'sending' | 'completed' | 'cancelled'
  batchSize: number
  batchDelayMs: number
  scheduledAt: string | null
  templateState: string | null
  rsvpListId: number | null
  createdAt: string
  completedAt: string | null
  source: 'manual' | 'birthday_scheduler' | 'fair_booth_reminder'
  extraNames?: string[]
  recipientNames?: string[]
}

export interface MessageRecipient {
  id: number
  personId: number
  firstName: string | null
  lastName: string | null
  phoneDisplay: string | null
  renderedContent: string | null
  status: 'pending' | 'sent' | 'failed' | 'skipped'
  errorMessage: string | null
  sentAt: string | null
}

export interface MessageWithRecipients extends Message {
  recipients: MessageRecipient[]
}

export function sendMessage(data: {
  content: string
  recipientIds: number[]
  excludeIds?: number[]
  groupIds?: number[]
  batchSize?: number
  batchDelayMs?: number
  customVarValues?: Record<string, string>
  scheduledAt?: string
  templateState?: string
  rsvpListId?: number | null
}): Promise<{messageId: number; jobId?: string; scheduled?: boolean}> {
  return viaServerFn(
    () => sendMessageFn({data}),
    () =>
      request<{messageId: number; jobId?: string; scheduled?: boolean}>('/messages/send', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

export function deleteMessages(ids: number[]): Promise<{success: boolean; deleted: number}> {
  return viaServerFn(
    () => deleteMessagesFn({data: {ids}}),
    () =>
      request<{success: boolean; deleted: number}>('/messages/delete', {
        method: 'POST',
        body: JSON.stringify({ids}),
      }),
  )
}

export function fetchMessages(params?: {search?: string}): Promise<Message[]> {
  return viaServerFn<Message[]>(
    () => getMessagesFn({data: {search: params?.search || undefined}}),
    () => request<Message[]>(`/messages${buildQueryString(params)}`),
  )
}

export function fetchMessage(id: number): Promise<MessageWithRecipients> {
  return viaServerFn<MessageWithRecipients>(
    () => getMessageFn({data: {id}}),
    () => request<MessageWithRecipients>(`/messages/${id}`),
  )
}

export interface MessageStatus {
  status: string
  sentCount: number
  failedCount: number
  skippedCount: number
  totalRecipients: number
  isProcessing: boolean
}

export function fetchMessageStatus(id: number): Promise<MessageStatus> {
  return viaServerFn(
    () => getMessageStatusFn({data: {id}}),
    () => request<MessageStatus>(`/messages/${id}/status`),
  )
}

export function cancelMessage(id: number): Promise<{success: boolean; draftId?: number}> {
  return viaServerFn(
    () => cancelMessageFn({data: {id}}),
    () => request<{success: boolean; draftId?: number}>(`/messages/${id}/cancel`, {method: 'POST'}),
  )
}

export function sendNowMessage(id: number): Promise<{success: boolean; jobId: string}> {
  return viaServerFn(
    () => sendMessageNowFn({data: {id}}),
    () => request<{success: boolean; jobId: string}>(`/messages/${id}/send-now`, {method: 'POST'}),
  )
}

export function resumeMessage(id: number): Promise<{success: boolean; jobId: string}> {
  return viaServerFn(
    () => resumeMessageFn({data: {id}}),
    () => request<{success: boolean; jobId: string}>(`/messages/${id}/resume`, {method: 'POST'}),
  )
}

export function resendFailedMessage(id: number): Promise<{success: boolean; jobId: string; resent: number}> {
  return viaServerFn(
    () => resendFailedMessageFn({data: {id}}),
    () => request<{success: boolean; jobId: string; resent: number}>(`/messages/${id}/resend-failed`, {method: 'POST'}),
  )
}

export function duplicateMessage(id: number): Promise<Draft> {
  return viaServerFn(
    // The new draft's row, without groupIds/groupNames, as /api/messages/:id/duplicate answers.
    () => duplicateMessageFn({data: {id}}) as Promise<Draft>,
    () => request<Draft>(`/messages/${id}/duplicate`, {method: 'POST'}),
  )
}

export function updateMessage(
  id: number,
  data: {
    content: string
    recipientIds: number[]
    excludeIds?: number[]
    groupIds?: number[]
    batchSize?: number
    batchDelayMs?: number
    customVarValues?: Record<string, string>
    scheduledAt?: string
    templateState?: string
    rsvpListId?: number | null
  },
): Promise<{messageId: number; scheduled?: boolean}> {
  return viaServerFn(
    () => updateMessageFn({data: {id, body: data}}),
    () =>
      request<{messageId: number; scheduled?: boolean}>(`/messages/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

// Drafts
export interface Draft {
  id: number
  name: string | null
  content: string
  recipientMode: 'group' | 'individual'
  groupIds: number[]
  groupNames: string[]
  selectedIndividualIds: string | null
  excludeIds: string | null
  batchSize: number
  batchDelayMs: number
  scheduledAt: string | null
  templateState: string | null
  rsvpListId: number | null
  recipientCount?: number
  renderedPreview?: string | null
  extraNames?: string[]
  createdAt: string
  updatedAt: string
}

export function fetchDrafts(params?: {search?: string}): Promise<Draft[]> {
  return viaServerFn(
    () => getDraftsFn({data: {search: params?.search || undefined}}),
    () => request<Draft[]>(`/drafts${buildQueryString(params)}`),
  )
}

export function fetchDraft(id: number): Promise<Draft> {
  return viaServerFn(
    () => getDraftFn({data: {id}}),
    () => request<Draft>(`/drafts/${id}`),
  )
}

// The create and update answers are the draft row without groupIds/groupNames, as from /api/drafts.
export function createDraft(data: Partial<Omit<Draft, 'id' | 'createdAt' | 'updatedAt'>>): Promise<Draft> {
  return viaServerFn(
    () => createDraftFn({data}) as Promise<Draft>,
    () =>
      request<Draft>('/drafts', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

export function updateDraft(id: number, data: Partial<Omit<Draft, 'id' | 'createdAt' | 'updatedAt'>>): Promise<Draft> {
  return viaServerFn(
    () => updateDraftFn({data: {id, body: data}}) as Promise<Draft>,
    () =>
      request<Draft>(`/drafts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function duplicateDraft(id: number): Promise<Draft> {
  return viaServerFn(
    () => duplicateDraftFn({data: {id}}) as Promise<Draft>,
    () => request<Draft>(`/drafts/${id}/duplicate`, {method: 'POST'}),
  )
}

export function deleteDrafts(ids: number[]): Promise<{success: boolean; deleted: number}> {
  return viaServerFn(
    () => deleteDraftsFn({data: {ids}}),
    () =>
      request<{success: boolean; deleted: number}>('/drafts/delete', {
        method: 'POST',
        body: JSON.stringify({ids}),
      }),
  )
}

// Templates
export interface TemplateVariable {
  name: string
  type: 'text' | 'date'
}

export interface Template {
  id: number
  name: string
  content: string
  customVariables: string | null
  createdAt: string
  updatedAt: string
}

export function fetchTemplates(params?: {search?: string}): Promise<Template[]> {
  return viaServerFn(
    () => getTemplatesFn({data: {search: params?.search || undefined}}),
    () => request<Template[]>(`/templates${buildQueryString(params)}`),
  )
}

export function fetchTemplate(id: number): Promise<Template> {
  return viaServerFn(
    () => getTemplateFn({data: {id}}),
    () => request<Template>(`/templates/${id}`),
  )
}

export function createTemplate(data: {
  name: string
  content?: string
  customVariables?: string | null
}): Promise<Template> {
  return viaServerFn(
    () => createTemplateFn({data}),
    () =>
      request<Template>('/templates', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

export function updateTemplate(
  id: number,
  data: {name?: string; content?: string; customVariables?: string | null},
): Promise<Template> {
  return viaServerFn(
    () => updateTemplateFn({data: {id, body: data}}),
    () =>
      request<Template>(`/templates/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function duplicateTemplate(id: number): Promise<Template> {
  return viaServerFn(
    () => duplicateTemplateFn({data: {id}}),
    () => request<Template>(`/templates/${id}/duplicate`, {method: 'POST'}),
  )
}

export function deleteTemplates(ids: number[]): Promise<{success: boolean; deleted: number}> {
  return viaServerFn(
    () => deleteTemplatesFn({data: {ids}}),
    () =>
      request<{success: boolean; deleted: number}>('/templates/delete', {
        method: 'POST',
        body: JSON.stringify({ids}),
      }),
  )
}

// Global Variables
export interface GlobalVariable {
  id: number
  name: string
  value: string
  createdAt: string
  updatedAt: string
}

export function fetchGlobalVariables(params?: {search?: string}): Promise<GlobalVariable[]> {
  return viaServerFn(
    () => getGlobalVariablesFn({data: {search: params?.search || undefined}}),
    () => request<GlobalVariable[]>(`/global-variables${buildQueryString(params)}`),
  )
}

export function fetchGlobalVariable(id: number): Promise<GlobalVariable> {
  return viaServerFn(
    () => getGlobalVariableFn({data: {id}}),
    () => request<GlobalVariable>(`/global-variables/${id}`),
  )
}

export function createGlobalVariable(data: {name: string; value: string}): Promise<GlobalVariable> {
  return viaServerFn(
    () => createGlobalVariableFn({data}),
    () =>
      request<GlobalVariable>('/global-variables', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

export function updateGlobalVariable(id: number, data: {name?: string; value?: string}): Promise<GlobalVariable> {
  return viaServerFn(
    () => updateGlobalVariableFn({data: {id, body: data}}),
    () =>
      request<GlobalVariable>(`/global-variables/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function deleteGlobalVariables(ids: number[]): Promise<{success: boolean; deleted: number}> {
  return viaServerFn(
    () => deleteGlobalVariablesFn({data: {ids}}),
    () =>
      request<{success: boolean; deleted: number}>('/global-variables/delete', {
        method: 'POST',
        body: JSON.stringify({ids}),
      }),
  )
}

// Import
export interface ImportPreview {
  people: Array<{
    firstName: string | null
    lastName: string | null
    phoneNumber: string
    phoneDisplay: string
    status: 'active' | 'inactive' | 'do_not_contact'
    groups: string[]
    isDuplicate: boolean
  }>
  totalPeople: number
  duplicates: number
  uniqueGroups: string[]
  groupCount: number
}

export function previewImport(csvData: string) {
  return viaServerFn<ImportPreview>(
    // A plain JSON Response, not a serialized result: see previewImportFn.
    async () => (await (await previewImportFn({data: {csvData}})).json()) as ImportPreview,
    () =>
      request<ImportPreview>('/import/preview', {
        method: 'POST',
        body: JSON.stringify({csvData}),
      }),
  )
}

export interface ImportResult {
  peopleCreated: number
  peopleUpdated: number
  peopleSkipped: number
  groupsCreated: number
  membershipsCreated: number
}

export function executeImport(people: ImportPreview['people'], skipDuplicates = true) {
  return viaServerFn<ImportResult>(
    () => executeImportFn({data: {people, skipDuplicates}}),
    () =>
      request<ImportResult>('/import/execute', {
        method: 'POST',
        body: JSON.stringify({people, skipDuplicates}),
      }),
  )
}

// Contacts - Import from macOS
export interface MacContactPhone {
  label: string
  value: string
  normalized: string
}

export interface MacContactMatch {
  id: string
  firstName: string
  lastName: string
  phones: MacContactPhone[]
  matchStatus: 'new' | 'exists' | 'differs'
  existingPersonId?: number
  differences?: {field: string; contact: string; existing: string}[]
}

export interface MacContactsResponse {
  contacts: MacContactMatch[]
  total: number
}

export function fetchMacContacts(): Promise<MacContactsResponse> {
  return viaServerFn(
    () => getMacContactsFn(),
    () => request<MacContactsResponse>('/contacts'),
  )
}

export function importMacContacts(
  contacts: {firstName: string; lastName: string; phoneNumber: string; phoneDisplay: string}[],
  skipDuplicates = true,
): Promise<{created: number; updated: number; skipped: number}> {
  return viaServerFn(
    () => importMacContactsFn({data: {contacts, skipDuplicates}}),
    () =>
      request<{created: number; updated: number; skipped: number}>('/contacts/import', {
        method: 'POST',
        body: JSON.stringify({contacts, skipDuplicates}),
      }),
  )
}

export function dismissContacts(
  contacts: {contactId: string; firstName?: string; lastName?: string}[],
): Promise<{dismissed: number}> {
  return viaServerFn(
    () => dismissContactsFn({data: {contacts}}),
    () =>
      request<{dismissed: number}>('/contacts/dismiss', {
        method: 'POST',
        body: JSON.stringify({contacts}),
      }),
  )
}

export interface DismissedContact {
  id: number
  contactId: string
  firstName: string | null
  lastName: string | null
  dismissedAt: string
}

export function fetchDismissedContacts(): Promise<{contacts: DismissedContact[]; total: number}> {
  return viaServerFn(
    () => getDismissedContactsFn(),
    () => request<{contacts: DismissedContact[]; total: number}>('/contacts/dismissed'),
  )
}

export function undismissContact(contactId: string): Promise<{success: boolean}> {
  return viaServerFn(
    () => undismissContactFn({data: {contactId}}),
    () => request<{success: boolean}>(`/contacts/dismiss/${contactId}`, {method: 'DELETE'}),
  )
}

// Contacts - Create in macOS
export function createMacContact(personId: number): Promise<unknown> {
  return viaServerFn<unknown>(
    () => createMacContactFn({data: {personId}}),
    () =>
      request('/contacts/create', {
        method: 'POST',
        body: JSON.stringify({personId}),
      }),
  )
}

export function createBulkMacContacts(personIds: number[]): Promise<unknown> {
  return viaServerFn<unknown>(
    () => createMacContactsFn({data: {personIds}}),
    () =>
      request('/contacts/create-bulk', {
        method: 'POST',
        body: JSON.stringify({personIds}),
      }),
  )
}

// Settings
export type Settings = Record<string, string>

export function fetchSettings(): Promise<Settings> {
  return viaServerFn(
    () => getSettingsFn(),
    () => request<Settings>('/settings'),
  )
}

export function updateSetting(key: string, value: string): Promise<{key: string; value: string}> {
  return viaServerFn(
    () => updateSettingFn({data: {key, value}}),
    () =>
      request<{key: string; value: string}>(`/settings/${key}`, {
        method: 'PUT',
        body: JSON.stringify({value}),
      }),
  )
}

/** Send a test message to the send-me-a-text webhook; fails with the reason when it doesn't arrive. */
export function sendTestWebhook(): Promise<{success: boolean}> {
  return viaServerFn(
    () => testWebhookFn(),
    () => request<{success: boolean}>('/settings/test-webhook', {method: 'POST'}),
  )
}

// Connections (saved sign-ins to Canva, Metricool, … — see server/lib/mcp-client)
export type ConnectionProvider = 'canva' | 'metricool'

export interface ConnectionSummary {
  provider: ConnectionProvider
  label: string
  configured: boolean
  missingEnv: string[]
  status: 'not_connected' | 'connected' | 'needs_reconnect'
  expiresAt: string | null
  lastCheckedAt: string | null
  lastError: string | null
}

export interface ConnectionCheckResult {
  ok: boolean
  reason?: 'not_connected' | 'needs_reconnect' | 'not_configured' | 'error'
  message?: string
  toolCount?: number
  connection: ConnectionSummary
}

export function fetchConnections(): Promise<ConnectionSummary[]> {
  return viaServerFn(
    () => getConnectionsFn(),
    () => request<ConnectionSummary[]>('/connections'),
  )
}

// Uses the 127.0.0.1 redirect when the app is open on the Mac itself, otherwise the public tunnel.
export function startConnection(provider: ConnectionProvider): Promise<{url: string}> {
  const host = window.location.hostname
  const target = host === '127.0.0.1' || host === 'localhost' ? 'local' : 'public'
  return viaServerFn(
    () => startConnectionFn({data: {provider, target}}),
    () => request<{url: string}>(`/connections/${provider}/start`, {method: 'POST', body: JSON.stringify({target})}),
  )
}

export function checkConnection(provider: ConnectionProvider): Promise<ConnectionCheckResult> {
  return viaServerFn(
    () => checkConnectionFn({data: {provider}}),
    () => request<ConnectionCheckResult>(`/connections/${provider}/check`, {method: 'POST'}),
  )
}

export function disconnectConnection(provider: ConnectionProvider): Promise<{ok: boolean}> {
  return viaServerFn(
    () => disconnectConnectionFn({data: {provider}}),
    () => request<{ok: boolean}>(`/connections/${provider}`, {method: 'DELETE'}),
  )
}

// Events Story (weekly "Upcoming events" Instagram/Facebook Story — server/services/events-story)
export interface StoryLineDraft {
  eventIds: number[]
  date: string
  endDate: string | null
  dayNumber: string
  month: string
  dayTimeLine: string
  line1: string
  line2: string | null
}

export interface StoryCandidate extends StoryLineDraft {
  title: string
  warnings: string[]
}

export interface RankedHour {
  hour: number
  score: number
}

export type EventsStoryRunStatus =
  'editing' | 'drafting' | 'awaiting_approval' | 'scheduling' | 'scheduled' | 'failed' | 'discarded'

export interface EventsStoryRun {
  id: number
  status: EventsStoryRunStatus
  failedStep: string | null
  error: string | null
  progressMessage: string | null
  progressPct: number
  postDate: string
  postMinute: number
  lines: StoryLineDraft[]
  canvaTransactionId: string | null
  previewPath: string | null
  exportPath: string | null
  metricoolPostId: string | null
  metricoolPlannerUrl: string | null
  stale: boolean
  createdAt: string
  updatedAt: string
}

export interface ConnectionCheck {
  ok: boolean
  reason?: 'not_connected' | 'needs_reconnect' | 'not_configured' | 'error'
  message?: string
}

export interface EventsStoryDay {
  postDate: string
  hours: RankedHour[]
  hoursSource: 'metricool' | 'fallback'
  candidates: StoryCandidate[]
  scheduledThatWeek: EventsStoryRun[]
}

export interface EventsStoryPrepare extends EventsStoryDay {
  connections: Record<ConnectionProvider, ConnectionCheck>
  ready: boolean
  today: string
  maxDate: string
  openRun: EventsStoryRun | null
}

export interface EventsStoryWeek {
  monday: string
  sunday: string
  scheduled: EventsStoryRun[]
}

export interface EventsStoryWeeks {
  today: string
  maxDate: string
  suggested: string
  weeks: EventsStoryWeek[]
}

export function fetchEventsStoryWeeks() {
  return viaServerFn(
    () => getEventsStoryWeeksFn() as Promise<EventsStoryWeeks>,
    () => request<EventsStoryWeeks>('/events-story/weeks'),
  )
}

// `date` resumes a saved post day; `week` (its Monday) lets the server pick the day in that week.
export function prepareEventsStory(opts: {date?: string; week?: string; fresh?: boolean}) {
  const params = new URLSearchParams()
  if (opts.date) params.set('date', opts.date)
  if (opts.week) params.set('week', opts.week)
  if (opts.fresh) params.set('fresh', '1')
  const qs = params.toString()
  return viaServerFn(
    () => prepareEventsStoryFn({data: Object.fromEntries(params)}) as unknown as Promise<EventsStoryPrepare>,
    () => request<EventsStoryPrepare>(`/events-story/prepare${qs ? `?${qs}` : ''}`),
  )
}

export function fetchEventsStoryDay(date: string) {
  return viaServerFn(
    () => getEventsStoryDayFn({data: {date}}) as unknown as Promise<EventsStoryDay>,
    () => request<EventsStoryDay>(`/events-story/day?date=${encodeURIComponent(date)}`),
  )
}

export function fetchOpenEventsStoryRun() {
  return viaServerFn(
    () => getOpenEventsStoryRunFn() as Promise<EventsStoryRun | null>,
    () => request<EventsStoryRun | null>('/events-story/runs/open'),
  )
}

export interface EventsStoryRunPage {
  runs: EventsStoryRun[]
  total: number
  page: number
  pageSize: number
}

export function fetchEventsStoryRuns(page: number, pageSize: number) {
  return viaServerFn(
    () => getEventsStoryRunsFn({data: {page: String(page), pageSize: String(pageSize)}}) as Promise<EventsStoryRunPage>,
    () => request<EventsStoryRunPage>(`/events-story/runs?page=${page}&pageSize=${pageSize}`),
  )
}

// What the progress poll reads while a run drafts or schedules in the background.
export function fetchEventsStoryRun(id: number) {
  return viaServerFn(
    () => getEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>,
    () => request<EventsStoryRun>(`/events-story/runs/${id}`),
  )
}

export interface StoryRunInput {
  postDate: string
  postMinute: number
  lines: StoryLineDraft[]
}

// Opens the 'editing' run the picker autosaves into.
export function startEventsStoryRun(input: StoryRunInput) {
  return viaServerFn(
    () => startEventsStoryRunFn({data: input}) as Promise<EventsStoryRun>,
    () => request<EventsStoryRun>('/events-story/runs', {method: 'POST', body: JSON.stringify(input)}),
  )
}

export function saveEventsStoryRun(id: number, input: StoryRunInput) {
  return viaServerFn(
    () => saveEventsStoryRunFn({data: {id, body: input}}) as Promise<EventsStoryRun>,
    () => request<EventsStoryRun>(`/events-story/runs/${id}`, {method: 'PUT', body: JSON.stringify(input)}),
  )
}

export function draftEventsStoryRun(id: number, input: StoryRunInput) {
  return viaServerFn(
    () => draftEventsStoryRunFn({data: {id, body: input}}) as Promise<EventsStoryRun>,
    () => request<EventsStoryRun>(`/events-story/runs/${id}/draft`, {method: 'POST', body: JSON.stringify(input)}),
  )
}

export function reopenEventsStoryRun(id: number) {
  return viaServerFn(
    () => reopenEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>,
    () => request<EventsStoryRun>(`/events-story/runs/${id}/edit`, {method: 'POST'}),
  )
}

export function retryEventsStoryRun(id: number) {
  return viaServerFn(
    () => retryEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>,
    () => request<EventsStoryRun>(`/events-story/runs/${id}/retry`, {method: 'POST'}),
  )
}

export type ApproveResult =
  {ok: true; run: EventsStoryRun} | {ok: false; late: true; suggestion: {postDate: string; postMinute: number} | null}

// Approve. When the chosen time has passed the server answers with a suggested new time (Express:
// a 409), which is resent here as `time` once Tyler confirms it.
export function approveEventsStoryRun(
  id: number,
  time?: {postDate: string; postMinute: number},
): Promise<ApproveResult> {
  return viaServerFn(
    () => approveEventsStoryRunFn({data: {id, body: time ?? {}}}) as Promise<ApproveResult>,
    () => approveEventsStoryRunViaExpress(id, time),
  )
}

async function approveEventsStoryRunViaExpress(
  id: number,
  time?: {postDate: string; postMinute: number},
): Promise<ApproveResult> {
  const res = await fetchOrUnreachable(`${BASE_URL}/events-story/runs/${id}/approve`, {
    method: 'POST',
    credentials: 'include',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(time ?? {}),
  })
  if (res.status === 409) {
    const body = (await readJson(res)) as {suggestion: {postDate: string; postMinute: number} | null}
    return {ok: false, late: true, suggestion: body.suggestion}
  }
  if (res.status >= 500) throw new Error(await serverErrorMessage(res))
  if (!res.ok) {
    const body = (await readJson(res).catch(() => ({}))) as {error?: string}
    throw new Error(body.error || `Request failed: ${res.status}`)
  }
  return {ok: true, run: (await readJson(res)) as EventsStoryRun}
}

export function discardEventsStoryRun(id: number) {
  return viaServerFn(
    () => discardEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>,
    () => request<EventsStoryRun>(`/events-story/runs/${id}/discard`, {method: 'POST'}),
  )
}

export function redraftEventsStoryRun(id: number) {
  return viaServerFn(
    () => redraftEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>,
    () => request<EventsStoryRun>(`/events-story/runs/${id}/redraft`, {method: 'POST'}),
  )
}

// Stats
export interface StatsResponse {
  people: {total: number; active: number; inactive: number; doNotContact: number}
  groups: {
    total: number
  }
  messages: {
    total: number
    totalRecipients: number
    totalSent: number
    totalFailed: number
    totalSkipped: number
    recentMessages: {
      id: number
      content: string
      renderedPreview: string | null
      status: string
      totalRecipients: number
      sentCount: number
      failedCount: number
      groupIds: number[]
      groupNames: string[]
      createdAt: string
      completedAt: string | null
    }[]
    scheduledMessages: {
      id: number
      content: string
      renderedPreview: string | null
      status: string
      totalRecipients: number
      groupIds: number[]
      groupNames: string[]
      scheduledAt: string | null
    }[]
  }
  drafts: {total: number}
  templates: {total: number}
}

export interface StatsOverTimeResponse {
  data: {label: string; sent: number; failed: number; skipped: number}[]
}

export function fetchStats(): Promise<StatsResponse> {
  return viaServerFn(
    () => getStatsFn(),
    () => request<StatsResponse>('/stats'),
  )
}

export function fetchStatsOverTime(params?: {from?: string; to?: string}): Promise<StatsOverTimeResponse> {
  return viaServerFn(
    () => getStatsOverTimeFn({data: {from: params?.from || undefined, to: params?.to || undefined}}),
    () => request<StatsOverTimeResponse>(`/stats/over-time${buildQueryString(params)}`),
  )
}

// Home
export interface HomeUpcomingBirthday {
  personId: number
  name: string
  daysUntil: number
  month: number
  day: number
  turningAge: number | null
}

export interface HomeUpcomingAnniversary {
  personId: number
  name: string
  daysUntil: number
  month: number
  day: number
  years: number | null
}

export interface HomePinnedItem {
  id: number
  type: 'person' | 'group' | 'template'
  itemId: number
  name: string
  subtitle: string
}

export interface HomeUpcomingChurchEvent {
  id: string
  title: string
  startDate: string
  endDate: string
  allDay: boolean
  location: string | null
  calendarName: string
  recurring: boolean
}

export interface HomeAttention {
  draftsOlderThan2Days: number
  rsvpsNeedingReplies: number
  nurseryNextMonthUnfinalized: boolean
  nurseryNextMonthLabel: string | null
  devotionsIncomplete: number
}

export interface HomeScheduledMessage {
  id: number
  scheduledAt: string | null
  totalRecipients: number
  preview: string | null
}

export interface HomeResponse {
  upcomingBirthdays: HomeUpcomingBirthday[]
  upcomingAnniversaries: HomeUpcomingAnniversary[]
  upcomingChurchEvents: HomeUpcomingChurchEvent[]
  calendarColors: Record<string, string>
  stats: {
    people: number
    groups: number
    templates: number
    messagesSentThisMonth: number
    devotionsTotal: number
    devotionsLatestNumber: number
    devotionsCompletionRate: number
    quotesTotal: number
    upcomingChurchEventsTotal: number
  }
  attention: HomeAttention
  scheduledMessages: HomeScheduledMessage[]
  pinnedItems: HomePinnedItem[]
}

// A server function under Start (the step 3 pilot); GET /api/home stays for the legacy build.
export function fetchHome(): Promise<HomeResponse> {
  return viaServerFn(
    () => getHome(),
    () => request<HomeResponse>('/home'),
  )
}

export function pinHomeItem(type: string, itemId: number) {
  return request<{id: number}>('/home/pin', {
    method: 'POST',
    body: JSON.stringify({type, itemId}),
  })
}

export function unpinHomeItem(id: number) {
  return request<{success: boolean}>(`/home/pin/${id}`, {method: 'DELETE'})
}

// Calendar
export interface CalendarInfo {
  name: string
  color: string
}

export interface CalendarEvent {
  id: string
  title: string
  startDate: string
  endDate: string
  allDay: boolean
  location: string | null
  calendarName: string
  recurring: boolean
}

export interface CalendarEventsResponse {
  events: CalendarEvent[]
  calendarNames: string[]
  missing: string[]
  calendarColors: Record<string, string>
  lastSyncedAt: string | null
  lastSyncError: string | null
}

export interface CalendarSyncResponse {
  ok: boolean
  events: number
  missing: string[]
  error?: string
  lastSyncedAt: string | null
}

export function fetchAvailableCalendars(): Promise<{calendars: CalendarInfo[]}> {
  return viaServerFn(
    () => getAvailableCalendarsFn(),
    () => request<{calendars: CalendarInfo[]}>('/calendar/calendars'),
  )
}

export function fetchCalendarEvents(days: number): Promise<CalendarEventsResponse> {
  return viaServerFn(
    () => getCalendarEventsFn({data: {days}}),
    () => request<CalendarEventsResponse>(`/calendar/events${buildQueryString({days})}`),
  )
}

export function triggerCalendarSync(): Promise<CalendarSyncResponse> {
  return viaServerFn(
    () => syncCalendarFn(),
    () => request<CalendarSyncResponse>('/calendar/sync', {method: 'POST'}),
  )
}

// Calendar Print
export type CalendarPrintEventStyle = 'bold' | 'regular'

export interface CalendarPrintPage {
  id: number
  year: number
  month: number
  theme: string | null
  themeColor: string | null
  themePlacement: string | null
  versePlacement: string | null
  schedulePlacement: string | null
  verseText: string | null
  verseReference: string | null
  hideNormalScheduleFooter: boolean
  createdAt: string
  updatedAt: string
}

export interface CalendarPrintEvent {
  id: number
  pageId: number
  date: string
  title: string
  style: CalendarPrintEventStyle
  sortOrder: number
  repeatRule: string | null // JSON RepeatRule — parse with parseRule from '@/lib/repeat-rules'
  createdAt: string
}

export type NormalScheduleItemType = 'line' | 'spacer'
export type NormalScheduleItemScope = 'default' | 'page'

export interface NormalScheduleItem {
  id: number
  scopeType: NormalScheduleItemScope
  scopeId: number | null
  type: NormalScheduleItemType
  text: string
  bold: boolean
  column: number
  eligibleDays: string
  hidden: boolean
  sortOrder: number
  createdAt: string
}

export interface NormalScheduleItemInput {
  id?: number // when present, preserve identity (update in place); otherwise insert new
  type: NormalScheduleItemType
  text: string
  bold: boolean
  column: number
  eligibleDays: string
  hidden?: boolean
  sortOrder?: number
}

export interface CalendarPrintDayOverride {
  id: number
  pageId: number
  date: string
  inlineItemIds: string // JSON-encoded number[]
  showNoKaya: boolean
  showNormalScheduleLabel: boolean
  createdAt: string
  updatedAt: string
}

export interface CalendarPrintPageResponse {
  page: CalendarPrintPage
  events: CalendarPrintEvent[]
  scheduleItems: NormalScheduleItem[]
  dayOverrides: CalendarPrintDayOverride[]
}

export function fetchCalendarPrintPage(year: number, month: number) {
  return viaServerFn<CalendarPrintPageResponse>(
    () => getCalendarPrintPageFn({data: {year, month}}),
    () => request<CalendarPrintPageResponse>(`/calendar-print/${year}/${month}`),
  )
}

export function updateCalendarPrintPage(
  year: number,
  month: number,
  data: {
    theme?: string | null
    themeColor?: string | null
    themePlacement?: string | null
    versePlacement?: string | null
    schedulePlacement?: string | null
    verseText?: string | null
    verseReference?: string | null
    hideNormalScheduleFooter?: boolean
    scheduleItems?: NormalScheduleItemInput[] | null
  },
) {
  return viaServerFn<CalendarPrintPage>(
    () => updateCalendarPrintPageFn({data: {year, month, body: data}}),
    () =>
      request<CalendarPrintPage>(`/calendar-print/${year}/${month}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function createCalendarPrintEvent(
  year: number,
  month: number,
  data: {
    date: string
    title: string
    style: CalendarPrintEventStyle
    sortOrder?: number
    repeatRule?: RepeatRule
  },
) {
  return viaServerFn<CalendarPrintEvent>(
    () => createCalendarPrintEventFn({data: {year, month, body: data}}),
    () =>
      request<CalendarPrintEvent>(`/calendar-print/${year}/${month}/events`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

export function updateCalendarPrintEvent(
  id: number,
  data: {
    date?: string
    title?: string
    style?: CalendarPrintEventStyle
    sortOrder?: number
    repeatRule?: RepeatRule
  },
) {
  return viaServerFn<CalendarPrintEvent>(
    () => updateCalendarPrintEventFn({data: {id, body: data}}),
    () =>
      request<CalendarPrintEvent>(`/calendar-print/events/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  )
}

export function deleteCalendarPrintEvent(id: number) {
  return viaServerFn<{success: boolean}>(
    () => deleteCalendarPrintEventFn({data: {id}}),
    () => request<{success: boolean}>(`/calendar-print/events/${id}`, {method: 'DELETE'}),
  )
}

export function fetchCalendarPrintDefaultSchedule() {
  return viaServerFn<{items: NormalScheduleItem[]}>(
    () => getCalendarPrintDefaultScheduleFn(),
    () => request<{items: NormalScheduleItem[]}>('/calendar-print/default-schedule'),
  )
}

export function updateCalendarPrintDefaultSchedule(items: NormalScheduleItemInput[]) {
  return viaServerFn<{items: NormalScheduleItem[]}>(
    () => updateCalendarPrintDefaultScheduleFn({data: {items}}),
    () =>
      request<{items: NormalScheduleItem[]}>('/calendar-print/default-schedule', {
        method: 'PUT',
        body: JSON.stringify({items}),
      }),
  )
}

export function upsertCalendarPrintDayOverride(
  year: number,
  month: number,
  data: {date: string; inlineItemIds: number[]; showNoKaya?: boolean; showNormalScheduleLabel?: boolean},
) {
  return viaServerFn<CalendarPrintDayOverride>(
    () => upsertCalendarPrintDayOverrideFn({data: {year, month, body: data}}),
    () =>
      request<CalendarPrintDayOverride>(`/calendar-print/${year}/${month}/day-overrides`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

export function deleteCalendarPrintDayOverride(id: number) {
  return viaServerFn<{success: boolean}>(
    () => deleteCalendarPrintDayOverrideFn({data: {id}}),
    () => request<{success: boolean}>(`/calendar-print/day-overrides/${id}`, {method: 'DELETE'}),
  )
}

// One Change for "Apply to all Sundays in May".
export function applyCalendarPrintDayOverride(
  year: number,
  month: number,
  data: {
    sourceDate: string
    dates: string[]
    inlineItemIds: number[]
    showNoKaya: boolean
    showNormalScheduleLabel: boolean
  },
) {
  return viaServerFn<{success: boolean; count: number}>(
    () => applyCalendarPrintDayOverrideFn({data: {year, month, body: data}}),
    () =>
      request<{success: boolean; count: number}>(`/calendar-print/${year}/${month}/day-overrides/apply`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  )
}

// Calendar Print History (docs/adr/0041)
export interface CalendarPrintHistoryEntry {
  id: number
  description: string
  createdAt: string // UTC 'YYYY-MM-DD HH:MM:SS'
  undone: boolean
  isBaseline: boolean
}

export interface CalendarPrintHistory {
  entries: CalendarPrintHistoryEntry[]
  canUndo: boolean
  canRedo: boolean
}

export function fetchCalendarPrintHistory() {
  return viaServerFn<CalendarPrintHistory>(
    () => getCalendarPrintHistoryFn(),
    () => request<CalendarPrintHistory>('/calendar-print/history'),
  )
}

export function undoCalendarPrint() {
  return viaServerFn<{description: string}>(
    () => undoCalendarPrintFn(),
    () => request<{description: string}>('/calendar-print/history/undo', {method: 'POST'}),
  )
}

export function redoCalendarPrint() {
  return viaServerFn<{description: string}>(
    () => redoCalendarPrintFn(),
    () => request<{description: string}>('/calendar-print/history/redo', {method: 'POST'}),
  )
}

export function restoreCalendarPrint(id: number) {
  return viaServerFn<{description: string}>(
    () => restoreCalendarPrintFn({data: {id}}),
    () => request<{description: string}>(`/calendar-print/history/${id}/restore`, {method: 'POST'}),
  )
}

// Year Copy (CONTEXT.md → Year Copy)
export interface YearCopyPreview {
  fromYear: number
  toYear: number
  sourceEvents: number
  toCopy: number
  skipped: string[]
  outOfYear: {title: string; date: string}[]
  existingEvents: number
  existingOverrides: number
}

export interface YearCopyResult {
  copied: number
  overrides: number
  deletedEvents: number
  deletedOverrides: number
  skipped: string[]
  outOfYear: {title: string; date: string}[]
  conflicts: {date: string; titles: string[]}[]
}

export function fetchYearCopyPreview(from: number, to: number) {
  return viaServerFn<YearCopyPreview>(
    () => getYearCopyPreviewFn({data: {from: String(from), to: String(to)}}),
    () => request<YearCopyPreview>(`/calendar-print/year-copy/preview?from=${from}&to=${to}`),
  )
}

export function runYearCopy(from: number, to: number) {
  return viaServerFn<YearCopyResult>(
    () => runYearCopyFn({data: {from, to}}),
    () =>
      request<YearCopyResult>('/calendar-print/year-copy', {
        method: 'POST',
        body: JSON.stringify({from, to}),
      }),
  )
}

// ─── Prayer Sheet ──────────────────────────────────────────────────────────────

export interface PrayerSheetEntry {
  id: number
  sundayId: number
  text: string
  sortOrder: number
  createdAt: string
}

export interface PrayerSheetSunday {
  id: number
  editionId: number
  sundayDate: string
  sortOrder: number
  createdAt: string
  entries: PrayerSheetEntry[]
}

export interface PrayerSheetEdition {
  id: number
  themeColor: string
  columnSplit: number | null
  sourcePhotoPath: string | null
  createdAt: string
  updatedAt: string
  sundays: PrayerSheetSunday[]
}

export interface PrayerSheetEditionSummary {
  id: number
  themeColor: string
  columnSplit: number | null
  createdAt: string
  updatedAt: string
  latestDate: string | null
  sundayCount: number
  entryCount: number
}

export interface PrayerSheetEditionList {
  items: PrayerSheetEditionSummary[]
  total: number
  page: number
  limit: number
}

export interface PrayerSheetSettings {
  id: number
  title: string
  scriptureText: string
  scriptureReference: string
  colorSunday1: string
  colorSunday2: string
  colorSunday3: string
  colorSunday4: string
  colorSunday5: string
  updatedAt: string
}

export interface PrayerSheetMinistryItem {
  id: number
  text: string
  bold: boolean
  sortOrder: number
}

export function fetchPrayerSheetEditions(params?: {page?: number; year?: number; search?: string}) {
  const q = new URLSearchParams()
  if (params?.page) q.set('page', String(params.page))
  if (params?.year) q.set('year', String(params.year))
  if (params?.search) q.set('search', params.search)
  return viaServerFn<PrayerSheetEditionList>(
    () => getPrayerSheetEditionsFn({data: Object.fromEntries(q)}),
    () => request<PrayerSheetEditionList>(`/prayer-sheet/editions?${q}`),
  )
}

export function fetchPrayerSheetEditionYears() {
  return viaServerFn<string[]>(
    () => getPrayerSheetEditionYearsFn(),
    () => request<string[]>('/prayer-sheet/editions/years'),
  )
}

export function createPrayerSheetEdition(newSundayDate: string) {
  return viaServerFn<PrayerSheetEdition>(
    () => createPrayerSheetEditionFn({data: {newSundayDate}}),
    () =>
      request<PrayerSheetEdition>('/prayer-sheet/editions', {
        method: 'POST',
        body: JSON.stringify({newSundayDate}),
      }),
  )
}

export function importPrayerSheetPhoto(imageData: string, mediaType: string) {
  return viaServerFn<PrayerSheetEdition>(
    () => importPrayerSheetPhotoFn({data: {imageData, mediaType}}),
    () =>
      request<PrayerSheetEdition>('/prayer-sheet/editions/import-photo', {
        method: 'POST',
        body: JSON.stringify({imageData, mediaType}),
      }),
  )
}

export function fetchPrayerSheetEdition(id: number) {
  return viaServerFn<PrayerSheetEdition>(
    () => getPrayerSheetEditionFn({data: {id}}),
    () => request<PrayerSheetEdition>(`/prayer-sheet/editions/${id}`),
  )
}

export function updatePrayerSheetEdition(id: number, data: {themeColor?: string; columnSplit?: number | null}) {
  return viaServerFn<PrayerSheetEdition>(
    () => updatePrayerSheetEditionFn({data: {id, body: data}}) as Promise<PrayerSheetEdition>,
    () =>
      request<PrayerSheetEdition>(`/prayer-sheet/editions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  )
}

export function deletePrayerSheetEdition(id: number) {
  return viaServerFn<{ok: boolean}>(
    () => deletePrayerSheetEditionFn({data: {id}}),
    () => request<{ok: boolean}>(`/prayer-sheet/editions/${id}`, {method: 'DELETE'}),
  )
}

export function addPrayerSheetSunday(editionId: number, sundayDate: string) {
  return viaServerFn<PrayerSheetSunday>(
    () => addPrayerSheetSundayFn({data: {id: editionId, body: {sundayDate}}}),
    () =>
      request<PrayerSheetSunday>(`/prayer-sheet/editions/${editionId}/sundays`, {
        method: 'POST',
        body: JSON.stringify({sundayDate}),
      }),
  )
}

export function reorderPrayerSheetSundays(editionId: number, orderedIds: number[]) {
  return viaServerFn<PrayerSheetEdition>(
    () => reorderPrayerSheetSundaysFn({data: {id: editionId, body: {orderedIds}}}) as Promise<PrayerSheetEdition>,
    () =>
      request<PrayerSheetEdition>(`/prayer-sheet/editions/${editionId}/sundays/reorder`, {
        method: 'PATCH',
        body: JSON.stringify({orderedIds}),
      }),
  )
}

export function reorderPrayerSheetEntries(sundayId: number, orderedIds: number[]) {
  return viaServerFn<{ok: boolean}>(
    () => reorderPrayerSheetEntriesFn({data: {id: sundayId, body: {orderedIds}}}),
    () =>
      request<{ok: boolean}>(`/prayer-sheet/sundays/${sundayId}/entries/reorder`, {
        method: 'PATCH',
        body: JSON.stringify({orderedIds}),
      }),
  )
}

export function deletePrayerSheetSunday(id: number) {
  return viaServerFn<{ok: boolean}>(
    () => deletePrayerSheetSundayFn({data: {id}}),
    () => request<{ok: boolean}>(`/prayer-sheet/sundays/${id}`, {method: 'DELETE'}),
  )
}

export function addPrayerSheetEntry(sundayId: number, text: string) {
  return viaServerFn<PrayerSheetEntry>(
    () => addPrayerSheetEntryFn({data: {id: sundayId, body: {text}}}),
    () =>
      request<PrayerSheetEntry>(`/prayer-sheet/sundays/${sundayId}/entries`, {
        method: 'POST',
        body: JSON.stringify({text}),
      }),
  )
}

export function updatePrayerSheetEntry(id: number, data: {text?: string; sortOrder?: number}) {
  return viaServerFn<PrayerSheetEntry>(
    () => updatePrayerSheetEntryFn({data: {id, body: data}}) as Promise<PrayerSheetEntry>,
    () =>
      request<PrayerSheetEntry>(`/prayer-sheet/entries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  )
}

export function deletePrayerSheetEntry(id: number) {
  return viaServerFn<{ok: boolean}>(
    () => deletePrayerSheetEntryFn({data: {id}}),
    () => request<{ok: boolean}>(`/prayer-sheet/entries/${id}`, {method: 'DELETE'}),
  )
}

export function fetchPrayerSheetSettings() {
  return viaServerFn<PrayerSheetSettings>(
    () => getPrayerSheetSettingsFn(),
    () => request<PrayerSheetSettings>('/prayer-sheet/settings'),
  )
}

export function updatePrayerSheetSettings(data: Partial<Omit<PrayerSheetSettings, 'id' | 'updatedAt'>>) {
  return viaServerFn<PrayerSheetSettings>(
    () => updatePrayerSheetSettingsFn({data}) as Promise<PrayerSheetSettings>,
    () =>
      request<PrayerSheetSettings>('/prayer-sheet/settings', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  )
}

export function fetchPrayerSheetMinistryItems() {
  return viaServerFn<PrayerSheetMinistryItem[]>(
    () => getPrayerSheetMinistryItemsFn(),
    () => request<PrayerSheetMinistryItem[]>('/prayer-sheet/ministry-items'),
  )
}

export function updatePrayerSheetMinistryItems(items: Array<{text: string; bold: boolean; sortOrder: number}>) {
  return viaServerFn<PrayerSheetMinistryItem[]>(
    () => replacePrayerSheetMinistryItemsFn({data: {items}}),
    () =>
      request<PrayerSheetMinistryItem[]>('/prayer-sheet/ministry-items', {
        method: 'PUT',
        body: JSON.stringify(items),
      }),
  )
}
