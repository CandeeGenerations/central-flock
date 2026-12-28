import type {RepeatRule} from '@/lib/repeat-rules'
import {saveExportedFile} from '@/lib/save-exported-file'
import {isGatewayStatus} from '@/lib/server-fn'
import {
  decideConsentFn,
  getBotActivityFn,
  getBotsFn,
  getConsentRequestFn,
  removeBotFn,
  switchOffBotFn,
} from '@/lib/server-fns/bots.functions'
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
import {
  createEventTypeFn,
  deleteEventTypeFn,
  getAvailableCalendarsFn,
  getCalendarEventsFn,
  getEventTypesFn,
  reorderEventTypesFn,
  setEventTypePickFn,
  syncCalendarFn,
  updateEventTypeFn,
} from '@/lib/server-fns/calendar.functions'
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
import {getHome, getWeekAheadFn} from '@/lib/server-fns/home.functions'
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
  /** Where Sign-in Codes go, masked (t•••@g•••.com). Only when sign-in is on. */
  ownerEmailMasked?: string | null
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
  return getDuplicatePeople()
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
  return getPeople({data: queryParams(params)})
}

export function fetchPerson(id: number) {
  return getPerson({data: {id}})
}

export function createPerson(data: Partial<Person> & {groupIds?: number[]}) {
  return createPersonFn({data})
}

export function updatePerson(id: number, data: Partial<Person>) {
  return updatePersonFn({data: {id, body: data}})
}

export function deletePerson(id: number) {
  return deletePersonFn({data: {id}})
}

export function togglePersonStatus(id: number) {
  return togglePersonStatusFn({data: {id}})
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
  return getGroups()
}

export function fetchGroup(id: number) {
  return getGroup({data: {id}}) as Promise<GroupWithMembers>
}

export function createGroup(data: {name: string; description?: string}) {
  return createGroupFn({data})
}

export function updateGroup(id: number, data: {name?: string; description?: string}) {
  return updateGroupFn({data: {id, body: data}})
}

export function deleteGroup(id: number) {
  return deleteGroupFn({data: {id}})
}

export function duplicateGroup(id: number) {
  return duplicateGroupFn({data: {id}})
}

export function addGroupMembers(groupId: number, personIds: number[]) {
  return addGroupMembersFn({data: {id: groupId, personIds}})
}

export async function exportGroupCSV(groupId: number) {
  const res = await fetch(`${BASE_URL}/groups/${groupId}/export`, {credentials: 'include'})
  if (!res.ok) throw new Error('Export failed')
  const filename = res.headers.get('Content-Disposition')?.match(/filename="(.+)"/)?.[1] || 'group-export.csv'
  await saveExportedFile(await res.blob(), filename, 'text/csv')
}

export function removeGroupMembers(groupId: number, personIds: number[]) {
  return removeGroupMembersFn({data: {id: groupId, personIds}})
}

export interface NonMembersResponse {
  data: Person[]
  total: number
  page: number
  limit: number
}

export function fetchNonMembers(groupId: number, params?: {search?: string; page?: number; limit?: number}) {
  return getNonMembers({data: {id: groupId, query: queryParams(params)}})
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
  fillAmericaWeekId?: number | null
}): Promise<{messageId: number; jobId?: string; scheduled?: boolean}> {
  return sendMessageFn({data})
}

export function deleteMessages(ids: number[]): Promise<{success: boolean; deleted: number}> {
  return deleteMessagesFn({data: {ids}})
}

export function fetchMessages(params?: {search?: string}): Promise<Message[]> {
  return getMessagesFn({data: {search: params?.search || undefined}})
}

export function fetchMessage(id: number): Promise<MessageWithRecipients> {
  return getMessageFn({data: {id}})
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
  return getMessageStatusFn({data: {id}})
}

export function cancelMessage(id: number): Promise<{success: boolean; draftId?: number}> {
  return cancelMessageFn({data: {id}})
}

export function sendNowMessage(id: number): Promise<{success: boolean; jobId: string}> {
  return sendMessageNowFn({data: {id}})
}

export function resumeMessage(id: number): Promise<{success: boolean; jobId: string}> {
  return resumeMessageFn({data: {id}})
}

export function resendFailedMessage(id: number): Promise<{success: boolean; jobId: string; resent: number}> {
  return resendFailedMessageFn({data: {id}})
}

export function duplicateMessage(id: number): Promise<Draft> {
  return duplicateMessageFn({data: {id}}) as Promise<Draft>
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
  return updateMessageFn({data: {id, body: data}})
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
  /** Set on a Fill America reminder put back as a draft: sending it still skips who has reported. */
  fillAmericaWeekId: number | null
  /** The Bot that last started or edited it ("from Grok"); null when you did. */
  botName: string | null
  recipientCount?: number
  renderedPreview?: string | null
  extraNames?: string[]
  createdAt: string
  updatedAt: string
}

export function fetchDrafts(params?: {search?: string}): Promise<Draft[]> {
  return getDraftsFn({data: {search: params?.search || undefined}})
}

export function fetchDraft(id: number): Promise<Draft> {
  return getDraftFn({data: {id}})
}

// The create and update answers are the draft row without groupIds/groupNames, as from /api/drafts.
export function createDraft(data: Partial<Omit<Draft, 'id' | 'createdAt' | 'updatedAt'>>): Promise<Draft> {
  return createDraftFn({data}) as Promise<Draft>
}

export function updateDraft(id: number, data: Partial<Omit<Draft, 'id' | 'createdAt' | 'updatedAt'>>): Promise<Draft> {
  return updateDraftFn({data: {id, body: data}}) as Promise<Draft>
}

export function duplicateDraft(id: number): Promise<Draft> {
  return duplicateDraftFn({data: {id}}) as Promise<Draft>
}

export function deleteDrafts(ids: number[]): Promise<{success: boolean; deleted: number}> {
  return deleteDraftsFn({data: {ids}})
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
  return getTemplatesFn({data: {search: params?.search || undefined}})
}

export function fetchTemplate(id: number): Promise<Template> {
  return getTemplateFn({data: {id}})
}

export function createTemplate(data: {
  name: string
  content?: string
  customVariables?: string | null
}): Promise<Template> {
  return createTemplateFn({data})
}

export function updateTemplate(
  id: number,
  data: {name?: string; content?: string; customVariables?: string | null},
): Promise<Template> {
  return updateTemplateFn({data: {id, body: data}})
}

export function duplicateTemplate(id: number): Promise<Template> {
  return duplicateTemplateFn({data: {id}})
}

export function deleteTemplates(ids: number[]): Promise<{success: boolean; deleted: number}> {
  return deleteTemplatesFn({data: {ids}})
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
  return getGlobalVariablesFn({data: {search: params?.search || undefined}})
}

export function fetchGlobalVariable(id: number): Promise<GlobalVariable> {
  return getGlobalVariableFn({data: {id}})
}

export function createGlobalVariable(data: {name: string; value: string}): Promise<GlobalVariable> {
  return createGlobalVariableFn({data})
}

export function updateGlobalVariable(id: number, data: {name?: string; value?: string}): Promise<GlobalVariable> {
  return updateGlobalVariableFn({data: {id, body: data}})
}

export function deleteGlobalVariables(ids: number[]): Promise<{success: boolean; deleted: number}> {
  return deleteGlobalVariablesFn({data: {ids}})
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
  return (async () => (await (await previewImportFn({data: {csvData}})).json()) as ImportPreview)()
}

export interface ImportResult {
  peopleCreated: number
  peopleUpdated: number
  peopleSkipped: number
  groupsCreated: number
  membershipsCreated: number
}

export function executeImport(people: ImportPreview['people'], skipDuplicates = true) {
  return executeImportFn({data: {people, skipDuplicates}})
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
  return getMacContactsFn()
}

export function importMacContacts(
  contacts: {firstName: string; lastName: string; phoneNumber: string; phoneDisplay: string}[],
  skipDuplicates = true,
): Promise<{created: number; updated: number; skipped: number}> {
  return importMacContactsFn({data: {contacts, skipDuplicates}})
}

export function dismissContacts(
  contacts: {contactId: string; firstName?: string; lastName?: string}[],
): Promise<{dismissed: number}> {
  return dismissContactsFn({data: {contacts}})
}

export interface DismissedContact {
  id: number
  contactId: string
  firstName: string | null
  lastName: string | null
  dismissedAt: string
}

export function fetchDismissedContacts(): Promise<{contacts: DismissedContact[]; total: number}> {
  return getDismissedContactsFn()
}

export function undismissContact(contactId: string): Promise<{success: boolean}> {
  return undismissContactFn({data: {contactId}})
}

// Contacts - Create in macOS
export function createMacContact(personId: number): Promise<unknown> {
  return createMacContactFn({data: {personId}})
}

export function createBulkMacContacts(personIds: number[]): Promise<unknown> {
  return createMacContactsFn({data: {personIds}})
}

// Settings
export type Settings = Record<string, string>

export function fetchSettings(): Promise<Settings> {
  return getSettingsFn()
}

export function updateSetting(key: string, value: string): Promise<{key: string; value: string}> {
  return updateSettingFn({data: {key, value}})
}

/** Send a test message to the send-me-a-text webhook; fails with the reason when it doesn't arrive. */
export function sendTestWebhook(): Promise<{success: boolean}> {
  return testWebhookFn()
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
  return getConnectionsFn()
}

// Uses the 127.0.0.1 redirect when the app is open on the Mac itself, otherwise the public tunnel.
export function startConnection(provider: ConnectionProvider): Promise<{url: string}> {
  const host = window.location.hostname
  const target = host === '127.0.0.1' || host === 'localhost' ? 'local' : 'public'
  return startConnectionFn({data: {provider, target}})
}

export function checkConnection(provider: ConnectionProvider): Promise<ConnectionCheckResult> {
  return checkConnectionFn({data: {provider}})
}

export function disconnectConnection(provider: ConnectionProvider): Promise<{ok: boolean}> {
  return disconnectConnectionFn({data: {provider}})
}

// Newest-first lists read a page at a time (server/lib/paged.ts): pass `nextCursor` for the next page.
export interface Paged<T> {
  entries: T[]
  nextCursor: number | null
}

// One Change in a History (CONTEXT.md → History, Change), shown by the shared History slide-over
// (src/components/history/history-controls.tsx).
export interface HistoryEntry {
  id: number
  description: string
  createdAt: string // UTC 'YYYY-MM-DD HH:MM:SS'
  undone: boolean
  isBaseline: boolean
}

/** One page of a History, with the undo/redo state and the current Change, which every page carries. */
export interface HistoryPage extends Paged<HistoryEntry> {
  canUndo: boolean
  canRedo: boolean
  currentId: number | null
}

// Bots: outside AIs signed in through MCP, shown as the Shepherd's Assistant (server/services/bots.ts)
export interface BotAreaSummary {
  id: string
  label: string
  description: string
}

export interface BotSummary {
  id: string
  name: string
  areas: BotAreaSummary[]
  approvedAt: string
  lastUsedAt: string | null
  switchedOffAt: string | null
}

/** The query string of /oauth/authorize, as the Bot sent it. */
export type AuthorizeParams = Partial<
  Record<
    'response_type' | 'client_id' | 'redirect_uri' | 'code_challenge' | 'code_challenge_method' | 'scope' | 'state',
    string
  >
>

export type ConsentRequest =
  | {
      ok: true
      botName: string
      redirectUri: string
      areas: (BotAreaSummary & {approved: boolean})[]
      approvedBefore: boolean
    }
  | {ok: false; error: string}

export function fetchConsentRequest(params: AuthorizeParams): Promise<ConsentRequest> {
  return getConsentRequestFn({data: params})
}

/** Allow (with the ticked Areas) or Deny (null); answers where to send the browser next. */
export function decideConsent(params: AuthorizeParams, approved: string[] | null): Promise<{redirectTo: string}> {
  return decideConsentFn({data: {params, approved}})
}

export function fetchBots(): Promise<BotSummary[]> {
  return getBotsFn()
}

export function switchOffBot(id: string): Promise<{ok: boolean}> {
  return switchOffBotFn({data: {id}})
}

export function removeBot(id: string): Promise<{ok: boolean}> {
  return removeBotFn({data: {id}})
}

/** One change a Bot made through MCP (plans/central-flock-mcp.md decision 29). */
export interface BotActivityEntry {
  id: number
  tool: string
  description: string
  /** An app path to what changed, or null. */
  link: string | null
  createdAt: string // UTC 'YYYY-MM-DD HH:MM:SS'
}

export function fetchBotActivity(botId: string, cursor?: number): Promise<Paged<BotActivityEntry>> {
  return getBotActivityFn({data: {botId, cursor}})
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
  return getEventsStoryWeeksFn() as Promise<EventsStoryWeeks>
}

// `date` resumes a saved post day; `week` (its Monday) lets the server pick the day in that week.
export function prepareEventsStory(opts: {date?: string; week?: string; fresh?: boolean}) {
  const params = new URLSearchParams()
  if (opts.date) params.set('date', opts.date)
  if (opts.week) params.set('week', opts.week)
  if (opts.fresh) params.set('fresh', '1')
  return prepareEventsStoryFn({data: Object.fromEntries(params)}) as unknown as Promise<EventsStoryPrepare>
}

export function fetchEventsStoryDay(date: string) {
  return getEventsStoryDayFn({data: {date}}) as unknown as Promise<EventsStoryDay>
}

export function fetchOpenEventsStoryRun() {
  return getOpenEventsStoryRunFn() as Promise<EventsStoryRun | null>
}

export interface EventsStoryRunPage {
  runs: EventsStoryRun[]
  total: number
  page: number
  pageSize: number
}

export function fetchEventsStoryRuns(page: number, pageSize: number) {
  return getEventsStoryRunsFn({data: {page: String(page), pageSize: String(pageSize)}}) as Promise<EventsStoryRunPage>
}

// What the progress poll reads while a run drafts or schedules in the background.
export function fetchEventsStoryRun(id: number) {
  return getEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>
}

export interface StoryRunInput {
  postDate: string
  postMinute: number
  lines: StoryLineDraft[]
}

// Opens the 'editing' run the picker autosaves into.
export function startEventsStoryRun(input: StoryRunInput) {
  return startEventsStoryRunFn({data: input}) as Promise<EventsStoryRun>
}

export function saveEventsStoryRun(id: number, input: StoryRunInput) {
  return saveEventsStoryRunFn({data: {id, body: input}}) as Promise<EventsStoryRun>
}

export function draftEventsStoryRun(id: number, input: StoryRunInput) {
  return draftEventsStoryRunFn({data: {id, body: input}}) as Promise<EventsStoryRun>
}

export function reopenEventsStoryRun(id: number) {
  return reopenEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>
}

export function retryEventsStoryRun(id: number) {
  return retryEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>
}

export type ApproveResult =
  {ok: true; run: EventsStoryRun} | {ok: false; late: true; suggestion: {postDate: string; postMinute: number} | null}

// Approve. When the chosen time has passed the server answers with a suggested new time (Express:
// a 409), which is resent here as `time` once Tyler confirms it.
export function approveEventsStoryRun(
  id: number,
  time?: {postDate: string; postMinute: number},
): Promise<ApproveResult> {
  return approveEventsStoryRunFn({data: {id, body: time ?? {}}}) as Promise<ApproveResult>
}

export function discardEventsStoryRun(id: number) {
  return discardEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>
}

export function redraftEventsStoryRun(id: number) {
  return redraftEventsStoryRunFn({data: {id}}) as Promise<EventsStoryRun>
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
  return getStatsFn()
}

export function fetchStatsOverTime(params?: {from?: string; to?: string}): Promise<StatsOverTimeResponse> {
  return getStatsOverTimeFn({data: {from: params?.from || undefined, to: params?.to || undefined}})
}

// Home
export interface HomeAttention {
  draftsOlderThan2Days: number
  rsvpsNeedingReplies: number
  nurseryNextMonthUnfinalized: boolean
  nurseryNextMonthLabel: string | null
  devotionsIncomplete: number
}

export interface HomeResponse {
  attention: HomeAttention
}

export function fetchHome(): Promise<HomeResponse> {
  return getHome()
}

/** Home's Week Ahead (CONTEXT.md → Week Ahead), as the server builds it. */
export type WeekAhead = Awaited<ReturnType<typeof getWeekAheadFn>>
export type WeekAheadService = WeekAhead['services'][number]

/** Home's Week Ahead for the seven days from `start`, a local date. */
export function fetchWeekAhead(start: string): Promise<WeekAhead> {
  const [y, m, d] = start.split('-').map(Number)
  const from = new Date(y, m - 1, d)
  const to = new Date(y, m - 1, d + 7)
  return getWeekAheadFn({data: {start, from: from.toISOString(), to: to.toISOString()}})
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
  /** The event's Event Type, if any, and whether a title keyword or a hand pick set it. */
  typeId: number | null
  typeSource: 'keyword' | 'picked' | null
  /** A synced Mac calendar event, or a Calendar Print Event (calendarName "Calendar Print"). */
  source: 'calendar' | 'print'
}

/** Central Flock's own label for calendar events, matched by title keywords or picked by hand. */
export interface EventType {
  id: number
  name: string
  color: string
  keywords: string[]
  sortOrder: number
}

export interface EventTypeInput {
  name: string
  color: string
  keywords: string[]
}

export interface CalendarEventsResponse {
  events: CalendarEvent[]
  eventTypes: EventType[]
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
  return getAvailableCalendarsFn()
}

export function fetchCalendarEvents(days: number): Promise<CalendarEventsResponse> {
  return getCalendarEventsFn({data: {days}})
}

export function triggerCalendarSync(): Promise<CalendarSyncResponse> {
  return syncCalendarFn()
}

export function fetchEventTypes(): Promise<EventType[]> {
  return getEventTypesFn()
}

export function createEventType(input: EventTypeInput): Promise<EventType> {
  return createEventTypeFn({data: input})
}

export function updateEventType(id: number, body: Partial<EventTypeInput>): Promise<EventType> {
  return updateEventTypeFn({data: {id, body}})
}

export function deleteEventType(id: number): Promise<{ok: true}> {
  return deleteEventTypeFn({data: {id}})
}

export function reorderEventTypes(ids: number[]): Promise<EventType[]> {
  return reorderEventTypesFn({data: {ids}})
}

/** A type id, null for "no type", or 'auto' to let title keywords decide again. */
export function setEventTypePick(eventUid: string, eventTypeId: number | null | 'auto'): Promise<{ok: true}> {
  return setEventTypePickFn({data: {eventUid, eventTypeId}})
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
  titleAtTop: boolean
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
  return getCalendarPrintPageFn({data: {year, month}})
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
    titleAtTop?: boolean
    scheduleItems?: NormalScheduleItemInput[] | null
  },
) {
  return updateCalendarPrintPageFn({data: {year, month, body: data}})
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
  return createCalendarPrintEventFn({data: {year, month, body: data}})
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
  return updateCalendarPrintEventFn({data: {id, body: data}})
}

export function deleteCalendarPrintEvent(id: number) {
  return deleteCalendarPrintEventFn({data: {id}})
}

export function fetchCalendarPrintDefaultSchedule() {
  return getCalendarPrintDefaultScheduleFn()
}

export function updateCalendarPrintDefaultSchedule(items: NormalScheduleItemInput[]) {
  return updateCalendarPrintDefaultScheduleFn({data: {items}})
}

export function upsertCalendarPrintDayOverride(
  year: number,
  month: number,
  data: {date: string; inlineItemIds: number[]; showNoKaya?: boolean; showNormalScheduleLabel?: boolean},
) {
  return upsertCalendarPrintDayOverrideFn({data: {year, month, body: data}})
}

export function deleteCalendarPrintDayOverride(id: number) {
  return deleteCalendarPrintDayOverrideFn({data: {id}})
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
  return applyCalendarPrintDayOverrideFn({data: {year, month, body: data}})
}

// Calendar Print History (docs/adr/0041), read a page at a time through the shared History slide-over
export function fetchCalendarPrintHistory(cursor?: number): Promise<HistoryPage> {
  return getCalendarPrintHistoryFn({data: {cursor}})
}

export function undoCalendarPrint() {
  return undoCalendarPrintFn()
}

export function redoCalendarPrint() {
  return redoCalendarPrintFn()
}

export function restoreCalendarPrint(id: number) {
  return restoreCalendarPrintFn({data: {id}})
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
  return getYearCopyPreviewFn({data: {from: String(from), to: String(to)}})
}

export function runYearCopy(from: number, to: number) {
  return runYearCopyFn({data: {from, to}})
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

export function fetchPrayerSheetEditions(params?: {page?: number; pageSize?: number; year?: number; search?: string}) {
  const q = new URLSearchParams()
  if (params?.page) q.set('page', String(params.page))
  if (params?.pageSize) q.set('pageSize', String(params.pageSize))
  if (params?.year) q.set('year', String(params.year))
  if (params?.search) q.set('search', params.search)
  return getPrayerSheetEditionsFn({data: Object.fromEntries(q)})
}

export function fetchPrayerSheetEditionYears() {
  return getPrayerSheetEditionYearsFn()
}

export function createPrayerSheetEdition(newSundayDate: string) {
  return createPrayerSheetEditionFn({data: {newSundayDate}})
}

export function importPrayerSheetPhoto(imageData: string, mediaType: string) {
  return importPrayerSheetPhotoFn({data: {imageData, mediaType}})
}

export function fetchPrayerSheetEdition(id: number) {
  return getPrayerSheetEditionFn({data: {id}})
}

export function updatePrayerSheetEdition(id: number, data: {themeColor?: string; columnSplit?: number | null}) {
  return updatePrayerSheetEditionFn({data: {id, body: data}}) as Promise<PrayerSheetEdition>
}

export function deletePrayerSheetEdition(id: number) {
  return deletePrayerSheetEditionFn({data: {id}})
}

export function addPrayerSheetSunday(editionId: number, sundayDate: string) {
  return addPrayerSheetSundayFn({data: {id: editionId, body: {sundayDate}}})
}

export function reorderPrayerSheetSundays(editionId: number, orderedIds: number[]) {
  return reorderPrayerSheetSundaysFn({data: {id: editionId, body: {orderedIds}}}) as Promise<PrayerSheetEdition>
}

export function reorderPrayerSheetEntries(sundayId: number, orderedIds: number[]) {
  return reorderPrayerSheetEntriesFn({data: {id: sundayId, body: {orderedIds}}})
}

export function deletePrayerSheetSunday(id: number) {
  return deletePrayerSheetSundayFn({data: {id}})
}

export function addPrayerSheetEntry(sundayId: number, text: string) {
  return addPrayerSheetEntryFn({data: {id: sundayId, body: {text}}})
}

export function updatePrayerSheetEntry(id: number, data: {text?: string; sortOrder?: number}) {
  return updatePrayerSheetEntryFn({data: {id, body: data}}) as Promise<PrayerSheetEntry>
}

export function deletePrayerSheetEntry(id: number) {
  return deletePrayerSheetEntryFn({data: {id}})
}

export function fetchPrayerSheetSettings() {
  return getPrayerSheetSettingsFn()
}

export function updatePrayerSheetSettings(data: Partial<Omit<PrayerSheetSettings, 'id' | 'updatedAt'>>) {
  return updatePrayerSheetSettingsFn({data}) as Promise<PrayerSheetSettings>
}

export function fetchPrayerSheetMinistryItems() {
  return getPrayerSheetMinistryItemsFn()
}

export function updatePrayerSheetMinistryItems(items: Array<{text: string; bold: boolean; sortOrder: number}>) {
  return replacePrayerSheetMinistryItemsFn({data: {items}})
}
