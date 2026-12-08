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

// Each call is a server function (src/lib/server-fns/schedules.functions.ts). Names, signatures and
// return types are as before, so the queryOptions factories in src/lib/queries/schedules.ts and
// their callers don't change.
//
// Where the server's row type is wider than the client's (a schedule's scheduleType is any schedule
// type in the schema; this file's Schedule lists the ones these screens show), the server function's
// result is cast to the client type, which is what the JSON from /api was read as.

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

export const fetchSchedulesSettings = () => getSchedulesSettings()

export const updateSchedulesSettings = (
  body: Partial<{
    nursery: Partial<SchedulesSettings['nursery']>
    specialMusic: Partial<SchedulesSettings['specialMusic']>
    fairBooth: Partial<SchedulesSettings['fairBooth']>
    musicSchedule: Partial<SchedulesSettings['musicSchedule']>
    sundaySchoolRoll: Partial<SchedulesSettings['sundaySchoolRoll']>
    workersNotes: Partial<SchedulesSettings['workersNotes']>
  }>,
) => updateSchedulesSettingsFn({data: body})

export type LogoSlot = 'print' | 'compact' | 'music_footer'

export const uploadSchedulesLogo = (imageData: string, slot: LogoSlot = 'print') =>
  uploadSchedulesLogoFn({data: {imageData, slot}})

export interface SendScheduleImageInput {
  imageData: string
  recipientIds: number[]
  caption?: string
}

export interface SendResult {
  results: {id: number; name: string; success: boolean; error?: string}[]
}

export const sendScheduleImage = (input: SendScheduleImageInput) => sendScheduleImageFn({data: input})

// ── Households ────────────────────────────────────────────────────────

export interface Household {
  id: number
  name: string
  members: {personId: number; firstName: string | null; lastName: string | null}[]
}

export const fetchHouseholds = () => getHouseholds()

export const createHousehold = (memberIds: number[], name?: string) => createHouseholdFn({data: {memberIds, name}})

export const updateHousehold = (id: number, body: {memberIds?: number[]; name?: string}) =>
  updateHouseholdFn({data: {id, body}})

export const deleteHousehold = (id: number) => deleteHouseholdFn({data: {id}})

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
  getSchedules({data: type ? {type} : undefined}) as Promise<Schedule[]>

export const fetchSchedule = (id: number) => getScheduleFn({data: {id}}) as Promise<Schedule>

export const createSpecialMusicSchedule = (input: {scopeStart: string; scopeEnd: string; scopeLabel?: string}) =>
  createScheduleFn({data: {scheduleType: 'special_music', ...input}}) as Promise<Schedule>

export const updateSchedule = (id: number, body: {scopeLabel?: string; status?: 'draft' | 'final'}) =>
  updateScheduleFn({data: {id, body}}) as Promise<Schedule>

export const deleteSchedule = (id: number) => deleteScheduleFn({data: {id}})

type DuplicatedSchedule = Schedule & {cellsCopied: number; cellsSkipped: number}

export const duplicateSchedule = (id: number, body: {scopeStart: string; scopeEnd: string; scopeLabel?: string}) =>
  duplicateScheduleFn({data: {id, body}}) as Promise<DuplicatedSchedule>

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
export const clearSpecialMusicCells = (scheduleId: number) => clearSpecialMusicCellsFn({data: {id: scheduleId}})

type SpecialMusicCells = {schedule: Schedule; cells: SpecialMusicCell[]; doubleBookings: DoubleBooking[]}

export const fetchSpecialMusicCells = (scheduleId: number) =>
  getSpecialMusicCellsFn({data: {id: scheduleId}}) as Promise<SpecialMusicCells>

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

export const fetchFairBoothSchedules = () => getFairBoothSchedules() as Promise<FairBoothScheduleListRow[]>

export const fetchFairBoothSchedule = (id: number) =>
  getFairBoothScheduleFn({data: {id}}) as Promise<FairBoothScheduleDetail>

export const createFairBoothSchedule = (input: {scopeStart: string; scopeLabel?: string}) =>
  createFairBoothScheduleFn({data: input}) as Promise<Schedule>

export const updateFairBoothSchedule = (id: number, body: {scopeStart?: string; scopeLabel?: string}) =>
  updateFairBoothScheduleFn({data: {id, body}}) as Promise<Schedule>

export const deleteFairBoothSchedule = (id: number) => deleteFairBoothScheduleFn({data: {id}})

export const upsertFairBoothRosterAttrs = (
  scheduleId: number,
  personId: number,
  body: {
    fairRole?: FairBoothFairRole
    initialsOverride?: string | null
    nameOverride?: string | null
    manualInclude?: boolean
  },
) => upsertFairBoothRosterAttrsFn({data: {id: scheduleId, personId, body}})

export const deleteFairBoothRosterAttrs = (scheduleId: number, personId: number) =>
  deleteFairBoothRosterAttrsFn({data: {id: scheduleId, personId}})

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
) => createFairBoothSignupFn({data: {id: scheduleId, body}})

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
) => updateFairBoothSignupFn({data: {id: scheduleId, signupId, body}})

export const deleteFairBoothSignup = (scheduleId: number, signupId: number) =>
  deleteFairBoothSignupFn({data: {id: scheduleId, signupId}})

export const moveFairBoothSignup = (scheduleId: number, signupId: number, direction: 'up' | 'down') =>
  moveFairBoothSignupFn({data: {id: scheduleId, signupId, direction}})

export const rowFairBoothSignup = (scheduleId: number, signupId: number, direction: 'up' | 'down' | 'reset') =>
  rowFairBoothSignupFn({data: {id: scheduleId, signupId, direction}})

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

export const fetchFairBoothReminders = (scheduleId: number) => getFairBoothReminders({data: {id: scheduleId}})

export const queueFairBoothReminders = (scheduleId: number, templateId: number) =>
  queueFairBoothRemindersFn({data: {id: scheduleId, body: {templateId}}})

export const fetchFairBoothReminderPreview = (runId: number) => getFairBoothReminderPreview({data: {id: runId}})

export const cancelFairBoothReminder = (runId: number) => cancelFairBoothReminderFn({data: {id: runId}})

export const rescheduleFairBoothReminder = (runId: number) => rescheduleFairBoothReminderFn({data: {id: runId}})

export const sendFairBoothReminderNow = (runId: number) => sendFairBoothReminderNowFn({data: {id: runId}})
