import {viaServerFn} from '@/lib/server-fn'
import {
  cancelFairBoothReminderFn,
  createFairBoothScheduleFn,
  createFairBoothSignupFn,
  deleteFairBoothRosterAttrsFn,
  deleteFairBoothScheduleFn,
  deleteFairBoothSignupFn,
  getFairBoothReminderPreview,
  getFairBoothReminders,
  getFairBoothScheduleFn,
  getFairBoothSchedules,
  moveFairBoothSignupFn,
  queueFairBoothRemindersFn,
  rescheduleFairBoothReminderFn,
  rowFairBoothSignupFn,
  sendFairBoothReminderNowFn,
  updateFairBoothScheduleFn,
  updateFairBoothSignupFn,
  upsertFairBoothRosterAttrsFn,
} from '@/lib/server-fns/fair-booth.functions'
import {
  clearSpecialMusicCellsFn,
  createHouseholdFn,
  createScheduleFn,
  deleteHouseholdFn,
  deleteScheduleFn,
  duplicateScheduleFn,
  getHouseholds,
  getScheduleFn,
  getSchedules,
  getSchedulesSettings,
  getSpecialMusicCellsFn,
  sendScheduleImageFn,
  updateHouseholdFn,
  updateScheduleFn,
  updateSchedulesSettingsFn,
  uploadSchedulesLogoFn,
} from '@/lib/server-fns/schedules.functions'

// Each call goes to its server function under TanStack Start and to /api/schedules (Express) in the
// legacy build (src/lib/server-fn.ts). Names, signatures and return types are as before, so the
// queryOptions factories in src/lib/queries/schedules.ts and their callers don't change.
//
// Where the server's row type is wider than the client's (a schedule's scheduleType is any schedule
// type in the schema; this file's Schedule lists the ones these screens show), the server function's
// result is cast to the client type, which is what the JSON from /api was read as.

const BASE_URL = '/api'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${url}`, {
    credentials: 'include',
    headers: {'Content-Type': 'application/json'},
    ...options,
  })
  if (res.status === 401 && !url.startsWith('/auth/')) {
    window.location.href = '/login'
    throw new Error('Unauthorized')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || `Request failed: ${res.status}`)
  }
  return res.json()
}

export type ScheduleType = 'nursery' | 'special_music' | 'fair_booth'

export interface FooterBlock {
  kind: 'quote' | 'note' | 'spacer'
  text: string
  bold?: boolean
}

// Page-1 bullet list of a Workers' Notes Edition. The three placeholder kinds
// carry no text — they render from the edition's own Term, Yearly Theme, and
// Mottos, so they cannot go stale when copied forward.
export interface WorkersNotesBlockSeed {
  kind: 'note' | 'spacer' | 'next_term_forms' | 'growth_plan' | 'month_themes'
  text: string
  bold?: boolean
}

export interface SchedulesSettings {
  logoPath: string | null
  // Squarer mark for image cards; falls back to logoPath when unset.
  compactLogoPath: string | null
  nursery: {
    titlePrefix: string
    footerBlocks: FooterBlock[]
  }
  specialMusic: {
    titlePrefix: string
    footerBlocks: FooterBlock[]
    singerGroupIds: number[]
    // Which Service Times the Special Music Schedule covers. See docs/adr/0025.
    serviceTimeIds: number[]
  }
  fairBooth: {
    titlePrefix: string
    rosterGroupIds: number[]
    minSignupsForBold: number
    gridPageFooterBlocks: FooterBlock[]
    rosterPageFooterBlocks: FooterBlock[]
    personalShiftsIntro: string
    // Local HH:MM a Reminder Run fires, the evening before the day it covers.
    // Changing it re-times every Run still pending.
    reminderSendTime: string
  }
  musicSchedule: {
    titlePrefix: string
    // Two printed headings per Service Time, keyed by service_time_id.
    serviceHeadings: Record<string, {music: string; booth: string}>
    footerBlocks: FooterBlock[]
    footerImagePath: string | null
    footerPlacement: 'last' | 'every' | 'never'
  }
  sundaySchoolRoll: {
    // Leads the printed title: "Attendance 2026 - 3rd Quarter (July -
    // September) | 3 yrs - Kindergarten". The printed word stays "Attendance"
    // even though the code calls this a Roll — see ADR 0029.
    titlePrefix: string
  }
  workersNotes: {
    churchName: string
    // Page 1 heads with the shared logo instead of the church-name line.
    useLogoHeader: boolean
    // Seeds a first edition's bullets only; later editions copy forward.
    defaultBlocks: WorkersNotesBlockSeed[]
  }
}

export const fetchSchedulesSettings = () =>
  viaServerFn<SchedulesSettings>(
    () => getSchedulesSettings(),
    () => request<SchedulesSettings>('/schedules/settings'),
  )

export const updateSchedulesSettings = (
  body: Partial<{
    nursery: Partial<SchedulesSettings['nursery']>
    specialMusic: Partial<SchedulesSettings['specialMusic']>
    fairBooth: Partial<SchedulesSettings['fairBooth']>
    musicSchedule: Partial<SchedulesSettings['musicSchedule']>
    sundaySchoolRoll: Partial<SchedulesSettings['sundaySchoolRoll']>
    workersNotes: Partial<SchedulesSettings['workersNotes']>
  }>,
) =>
  viaServerFn<SchedulesSettings>(
    () => updateSchedulesSettingsFn({data: body}),
    () => request<SchedulesSettings>('/schedules/settings', {method: 'PUT', body: JSON.stringify(body)}),
  )

export type LogoSlot = 'print' | 'compact' | 'music_footer'

export const uploadSchedulesLogo = (imageData: string, slot: LogoSlot = 'print') =>
  viaServerFn<{logoPath: string}>(
    () => uploadSchedulesLogoFn({data: {imageData, slot}}),
    () =>
      request<{logoPath: string}>('/schedules/settings/logo', {
        method: 'POST',
        body: JSON.stringify({imageData, slot}),
      }),
  )

export interface SendScheduleImageInput {
  imageData: string
  recipientIds: number[]
  caption?: string
}

export interface SendResult {
  results: {id: number; name: string; success: boolean; error?: string}[]
}

export const sendScheduleImage = (input: SendScheduleImageInput) =>
  viaServerFn<SendResult>(
    () => sendScheduleImageFn({data: input}),
    () => request<SendResult>('/schedules/send-image', {method: 'POST', body: JSON.stringify(input)}),
  )

// ── Households ────────────────────────────────────────────────────────

export interface Household {
  id: number
  name: string
  members: {personId: number; firstName: string | null; lastName: string | null}[]
}

export const fetchHouseholds = () =>
  viaServerFn<Household[]>(
    () => getHouseholds(),
    () => request<Household[]>('/schedules/households'),
  )

export const createHousehold = (memberIds: number[], name?: string) =>
  viaServerFn<Household>(
    () => createHouseholdFn({data: {memberIds, name}}),
    () => request<Household>('/schedules/households', {method: 'POST', body: JSON.stringify({memberIds, name})}),
  )

export const updateHousehold = (id: number, body: {memberIds?: number[]; name?: string}) =>
  viaServerFn<Household>(
    () => updateHouseholdFn({data: {id, body}}),
    () => request<Household>(`/schedules/households/${id}`, {method: 'PUT', body: JSON.stringify(body)}),
  )

export const deleteHousehold = (id: number) =>
  viaServerFn<{success: true}>(
    () => deleteHouseholdFn({data: {id}}),
    () => request<{success: true}>(`/schedules/households/${id}`, {method: 'DELETE'}),
  )

// ── Envelope CRUD ──────────────────────────────────────────────────────

export interface Schedule {
  id: number
  scheduleType: ScheduleType
  scopeKind: 'monthly' | 'date_range'
  month: number | null
  year: number | null
  scopeStart: string | null
  scopeEnd: string | null
  scopeLabel: string
  status: 'draft' | 'final'
  createdAt: string
  updatedAt: string
}

export const fetchSchedules = (type?: ScheduleType) =>
  viaServerFn<Schedule[]>(
    () => getSchedules({data: type ? {type} : undefined}) as Promise<Schedule[]>,
    () => request<Schedule[]>(`/schedules${type ? `?type=${type}` : ''}`),
  )

export const fetchSchedule = (id: number) =>
  viaServerFn<Schedule>(
    () => getScheduleFn({data: {id}}) as Promise<Schedule>,
    () => request<Schedule>(`/schedules/${id}`),
  )

export const createSpecialMusicSchedule = (input: {scopeStart: string; scopeEnd: string; scopeLabel?: string}) =>
  viaServerFn<Schedule>(
    () => createScheduleFn({data: {scheduleType: 'special_music', ...input}}) as Promise<Schedule>,
    () =>
      request<Schedule>('/schedules', {
        method: 'POST',
        body: JSON.stringify({scheduleType: 'special_music', ...input}),
      }),
  )

export const updateSchedule = (id: number, body: {scopeLabel?: string; status?: 'draft' | 'final'}) =>
  viaServerFn<Schedule>(
    () => updateScheduleFn({data: {id, body}}) as Promise<Schedule>,
    () => request<Schedule>(`/schedules/${id}`, {method: 'PATCH', body: JSON.stringify(body)}),
  )

export const deleteSchedule = (id: number) =>
  viaServerFn<{success: true}>(
    () => deleteScheduleFn({data: {id}}),
    () => request<{success: true}>(`/schedules/${id}`, {method: 'DELETE'}),
  )

type DuplicatedSchedule = Schedule & {cellsCopied: number; cellsSkipped: number}

export const duplicateSchedule = (id: number, body: {scopeStart: string; scopeEnd: string; scopeLabel?: string}) =>
  viaServerFn<DuplicatedSchedule>(
    () => duplicateScheduleFn({data: {id, body}}) as Promise<DuplicatedSchedule>,
    () =>
      request<DuplicatedSchedule>(`/schedules/${id}/duplicate`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  )

// ── Special-Music Schedule cells (date-range view over special_music) ──

export interface SpecialMusicCellPerformer {
  personId: number
  ordering: number
  firstName: string | null
  lastName: string | null
  // Effective render flag — cell override wins over person default.
  displayFirstNameOnly: boolean
  // Underlying values so the editor can show "auto / show / hide" tri-state.
  cellOverride: boolean | null
  personDefault: boolean
  displayName: string | null
  lastSangDate: string | null
}

export interface SpecialMusicCell {
  id: number
  date: string
  // null = a one-off service named by serviceLabel. See docs/adr/0025.
  serviceTimeId: number | null
  serviceLabel: string | null
  songTitle: string | null
  type: 'solo' | 'duet' | 'trio' | 'group' | 'instrumental' | 'other'
  status: 'will_perform' | 'needs_review' | 'performed'
  guestPerformers: string[]
  performers: SpecialMusicCellPerformer[]
}

// A Nursery Worker in the nursery for a service she is also singing in.
// Advisory only, derived live, never printed. See docs/adr/0026.
export interface DoubleBooking {
  personId: number
  personName: string
  date: string
  serviceTimeId: number
  serviceName: string
  nurseryAssignmentId: number
  nurseryWorkerId: number
  nurserySlot: number
  specialMusicId: number
  specialMusicTitle: string | null
}

/** Empties a special-music schedule — the entries in its scope, not the envelope. */
export const clearSpecialMusicCells = (scheduleId: number) =>
  viaServerFn<{deleted: number}>(
    () => clearSpecialMusicCellsFn({data: {id: scheduleId}}),
    () => request<{deleted: number}>(`/schedules/${scheduleId}/cells`, {method: 'DELETE'}),
  )

type SpecialMusicCells = {schedule: Schedule; cells: SpecialMusicCell[]; doubleBookings: DoubleBooking[]}

export const fetchSpecialMusicCells = (scheduleId: number) =>
  viaServerFn<SpecialMusicCells>(
    () => getSpecialMusicCellsFn({data: {id: scheduleId}}) as Promise<SpecialMusicCells>,
    () => request<SpecialMusicCells>(`/schedules/${scheduleId}/cells`),
  )

// Every Schedules key starts with 'schedules'. Ids may be route param strings or numbers; the keys
// store numbers, so both share one cache entry. Reads go through schedulesQueries
// (src/lib/queries/schedules.ts).
export const schedulesKeys = {
  all: ['schedules'] as const,
  settings: ['schedules', 'settings'] as const,
  households: ['schedules', 'households'] as const,
  list: (type?: ScheduleType) => ['schedules', 'list', type ?? 'all'] as const,
  schedule: (id: number | string) => ['schedules', 'detail', Number(id)] as const,
  cells: (id: number | string) => ['schedules', 'cells', Number(id)] as const,
  // Every schedule's cells, e.g. after a Special changes, since Special Music cells show Specials.
  allCells: ['schedules', 'cells'] as const,
  fairBoothList: ['schedules', 'fair-booth', 'list'] as const,
  fairBooth: (id: number | string) => ['schedules', 'fair-booth', Number(id)] as const,
  fairBoothReminders: (id: number | string) => ['schedules', 'fair-booth', Number(id), 'reminders'] as const,
  fairBoothReminderPreview: (runId: number | string) =>
    ['schedules', 'fair-booth', 'reminder-preview', Number(runId)] as const,
}

// ── Fair Booth ─────────────────────────────────────────────────────────

export type FairBoothFairRole = 'worker' | 'asst_unit' | 'unit_leader' | 'asst_fair_mgr' | 'fair_mgr'
export type FairBoothShiftRole = 'worker' | 'asst_unit' | 'unit_leader'

export interface FairBoothScheduleListRow extends Schedule {
  signupCount: number
}

export interface FairBoothRosterAttr {
  id: number
  scheduleId: number
  personId: number
  fairRole: FairBoothFairRole
  initialsOverride: string | null
  nameOverride: string | null
  manualInclude: boolean
}

export interface FairBoothSignup {
  id: number
  scheduleId: number
  personId: number
  dayDate: string
  startMinute: number
  endMinute: number
  shiftRole: FairBoothShiftRole
  sortOrder: number
  displayRowOverride: number | null
}

export interface FairBoothScheduleDetail {
  schedule: Schedule
  people: {id: number; firstName: string | null; lastName: string | null; isHispanic: boolean}[]
  rosterPersonIds: number[]
  rosterAttrs: FairBoothRosterAttr[]
  signups: FairBoothSignup[]
}

export const fetchFairBoothSchedules = () =>
  viaServerFn<FairBoothScheduleListRow[]>(
    () => getFairBoothSchedules() as Promise<FairBoothScheduleListRow[]>,
    () => request<FairBoothScheduleListRow[]>('/schedules/fair-booth/'),
  )

export const fetchFairBoothSchedule = (id: number) =>
  viaServerFn<FairBoothScheduleDetail>(
    () => getFairBoothScheduleFn({data: {id}}) as Promise<FairBoothScheduleDetail>,
    () => request<FairBoothScheduleDetail>(`/schedules/fair-booth/${id}`),
  )

export const createFairBoothSchedule = (input: {scopeStart: string; scopeLabel?: string}) =>
  viaServerFn<Schedule>(
    () => createFairBoothScheduleFn({data: input}) as Promise<Schedule>,
    () => request<Schedule>('/schedules/fair-booth/', {method: 'POST', body: JSON.stringify(input)}),
  )

export const updateFairBoothSchedule = (id: number, body: {scopeStart?: string; scopeLabel?: string}) =>
  viaServerFn<Schedule>(
    () => updateFairBoothScheduleFn({data: {id, body}}) as Promise<Schedule>,
    () => request<Schedule>(`/schedules/fair-booth/${id}`, {method: 'PATCH', body: JSON.stringify(body)}),
  )

export const deleteFairBoothSchedule = (id: number) =>
  viaServerFn<{success: true}>(
    () => deleteFairBoothScheduleFn({data: {id}}),
    () => request<{success: true}>(`/schedules/fair-booth/${id}`, {method: 'DELETE'}),
  )

export const upsertFairBoothRosterAttrs = (
  scheduleId: number,
  personId: number,
  body: {
    fairRole?: FairBoothFairRole
    initialsOverride?: string | null
    nameOverride?: string | null
    manualInclude?: boolean
  },
) =>
  viaServerFn<FairBoothRosterAttr>(
    () => upsertFairBoothRosterAttrsFn({data: {id: scheduleId, personId, body}}),
    () =>
      request<FairBoothRosterAttr>(`/schedules/fair-booth/${scheduleId}/roster-attrs/${personId}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
  )

export const deleteFairBoothRosterAttrs = (scheduleId: number, personId: number) =>
  viaServerFn<{success: true}>(
    () => deleteFairBoothRosterAttrsFn({data: {id: scheduleId, personId}}),
    () => request<{success: true}>(`/schedules/fair-booth/${scheduleId}/roster-attrs/${personId}`, {method: 'DELETE'}),
  )

export const createFairBoothSignup = (
  scheduleId: number,
  body: {
    personId: number
    dayDate: string
    startMinute: number
    endMinute: number
    shiftRole: FairBoothShiftRole
    sortOrder?: number
    displayRowOverride?: number | null
  },
) =>
  viaServerFn<FairBoothSignup>(
    () => createFairBoothSignupFn({data: {id: scheduleId, body}}),
    () =>
      request<FairBoothSignup>(`/schedules/fair-booth/${scheduleId}/signups`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  )

export const updateFairBoothSignup = (
  scheduleId: number,
  signupId: number,
  body: Partial<{
    personId: number
    dayDate: string
    startMinute: number
    endMinute: number
    shiftRole: FairBoothShiftRole
    sortOrder: number
    displayRowOverride: number | null
  }>,
) =>
  viaServerFn<FairBoothSignup>(
    () => updateFairBoothSignupFn({data: {id: scheduleId, signupId, body}}),
    () =>
      request<FairBoothSignup>(`/schedules/fair-booth/${scheduleId}/signups/${signupId}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
  )

export const deleteFairBoothSignup = (scheduleId: number, signupId: number) =>
  viaServerFn<{success: true}>(
    () => deleteFairBoothSignupFn({data: {id: scheduleId, signupId}}),
    () => request<{success: true}>(`/schedules/fair-booth/${scheduleId}/signups/${signupId}`, {method: 'DELETE'}),
  )

export const moveFairBoothSignup = (scheduleId: number, signupId: number, direction: 'up' | 'down') =>
  viaServerFn<{success: true}>(
    () => moveFairBoothSignupFn({data: {id: scheduleId, signupId, direction}}),
    () =>
      request<{success: true}>(`/schedules/fair-booth/${scheduleId}/signups/${signupId}/move`, {
        method: 'POST',
        body: JSON.stringify({direction}),
      }),
  )

export const rowFairBoothSignup = (scheduleId: number, signupId: number, direction: 'up' | 'down' | 'reset') =>
  viaServerFn<{displayRowOverride: number | null}>(
    () => rowFairBoothSignupFn({data: {id: scheduleId, signupId, direction}}),
    () =>
      request<{displayRowOverride: number | null}>(`/schedules/fair-booth/${scheduleId}/signups/${signupId}/row`, {
        method: 'POST',
        body: JSON.stringify({direction}),
      }),
  )

// ── Fair Booth Reminder Runs ───────────────────────────────────────────

export type FairBoothReminderRunStatus = 'scheduled' | 'sending' | 'completed' | 'skipped' | 'past_due' | 'canceled'

export interface FairBoothReminderRun {
  id: number
  scheduleId: number
  // The day being worked — the text goes out the evening before.
  targetDay: string
  templateId: number
  scheduledAt: string
  status: FairBoothReminderRunStatus
  messageId: number | null
  error: string | null
  // Computed live on every fetch, not stored — reflects signups made since
  // the Run was queued.
  recipientCount: number
  message: {id: number; status: string; sentCount: number; failedCount: number; totalRecipients: number} | null
}

export interface FairBoothReminderPreviewRecipient {
  personId: number
  name: string
  phoneNumber: string | null
  timeSlot: string
  rendered: string
  skipReason?: 'no_phone' | 'inactive'
}

type FairBoothReminders = {sendTime: string; runs: FairBoothReminderRun[]}

export const fetchFairBoothReminders = (scheduleId: number) =>
  viaServerFn<FairBoothReminders>(
    () => getFairBoothReminders({data: {id: scheduleId}}),
    () => request<FairBoothReminders>(`/schedules/fair-booth/${scheduleId}/reminders`),
  )

export const queueFairBoothReminders = (scheduleId: number, templateId: number) =>
  viaServerFn<{created: number; total: number}>(
    () => queueFairBoothRemindersFn({data: {id: scheduleId, body: {templateId}}}),
    () =>
      request<{created: number; total: number}>(`/schedules/fair-booth/${scheduleId}/reminders`, {
        method: 'POST',
        body: JSON.stringify({templateId}),
      }),
  )

type FairBoothReminderPreview = {
  targetDay: string
  scheduledAt: string
  status: FairBoothReminderRunStatus
  error?: string
  recipients: FairBoothReminderPreviewRecipient[]
}

export const fetchFairBoothReminderPreview = (runId: number) =>
  viaServerFn<FairBoothReminderPreview>(
    () => getFairBoothReminderPreview({data: {id: runId}}),
    () => request<FairBoothReminderPreview>(`/schedules/fair-booth/reminders/${runId}/preview`),
  )

export const cancelFairBoothReminder = (runId: number) =>
  viaServerFn<{success: true}>(
    () => cancelFairBoothReminderFn({data: {id: runId}}),
    () => request<{success: true}>(`/schedules/fair-booth/reminders/${runId}/cancel`, {method: 'POST'}),
  )

export const rescheduleFairBoothReminder = (runId: number) =>
  viaServerFn<{success: true}>(
    () => rescheduleFairBoothReminderFn({data: {id: runId}}),
    () => request<{success: true}>(`/schedules/fair-booth/reminders/${runId}/reschedule`, {method: 'POST'}),
  )

type SendReminderNowResult = {status: FairBoothReminderRunStatus; sent: number; skipped: number; error?: string}

export const sendFairBoothReminderNow = (runId: number) =>
  viaServerFn<SendReminderNowResult>(
    () => sendFairBoothReminderNowFn({data: {id: runId}}),
    () => request<SendReminderNowResult>(`/schedules/fair-booth/reminders/${runId}/send-now`, {method: 'POST'}),
  )
