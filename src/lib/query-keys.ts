export const queryKeys = {
  home: ['home'] as const,
  /** Home's Week Ahead from a local date; with no date, the prefix of every week. */
  weekAhead: ['week-ahead'] as const,
  weekAheadFrom: (start: string) => ['week-ahead', start] as const,
  /** Pins on Home (CONTEXT.md → Pin). */
  pins: ['pins'] as const,
  /** Whether a password is required and set; read by the shell, login and the home page. */
  authStatus: ['auth-status'] as const,
  /** Every usage (frecency) key starts with this. */
  usage: ['usage'] as const,
  usageRecents: ['usage', 'recents'] as const,
  usageSections: ['usage', 'sections'] as const,
  /** Every top-bar record name; any saved change refetches the one on screen (src/lib/query-client.ts). */
  usagePageEntities: ['usage', 'page-entity'] as const,
  usagePageEntity: (path: string) => ['usage', 'page-entity', path] as const,
  stats: ['stats'] as const,
  /** Every stats-over-time range; with no range, the prefix of them all. */
  statsOverTime: ['stats-over-time'] as const,
  statsOverTimeRange: (from?: string, to?: string) => ['stats-over-time', from ?? '', to ?? ''] as const,
  people: ['people'] as const,
  duplicates: ['duplicates'] as const,
  // No id: the prefix of every person's detail, for saves that can change several people at once.
  person: (id?: string | number) => {
    if (id !== undefined) return ['person', String(id)] as const
    return ['person'] as const
  },
  groups: ['groups'] as const,
  group: (id: string | number) => ['group', String(id)] as const,
  messages: (search?: string) => {
    if (search !== undefined) return ['messages', search] as const
    return ['messages'] as const
  },
  /** One message; with no id, the prefix of every message detail. */
  message: (id?: string | number) => {
    if (id !== undefined) return ['message', String(id)] as const
    return ['message'] as const
  },
  drafts: (search?: string) => {
    if (search !== undefined) return ['drafts', search] as const
    return ['drafts'] as const
  },
  draft: (id: string | number) => ['draft', String(id)] as const,
  templates: (search?: string) => {
    if (search !== undefined) return ['templates', search] as const
    return ['templates'] as const
  },
  template: (id: string | number) => ['template', String(id)] as const,
  globalVariables: (search?: string) => {
    if (search !== undefined) return ['globalVariables', search] as const
    return ['globalVariables'] as const
  },
  globalVariable: (id: string | number) => ['globalVariable', String(id)] as const,
  // Mac Contacts import. Kept on the keys the import screen used before the factories.
  macContacts: ['mac-contacts'] as const,
  dismissedContacts: ['dismissed-contacts'] as const,
  settings: ['settings'] as const,
  availableCalendars: ['available-calendars'] as const,
  connections: ['connections'] as const,
  bots: ['bots'] as const,
  /** One Bot's activity list (under the bots prefix, so refreshing the Bots refreshes it too). */
  botActivity: (botId: string) => ['bots', 'activity', botId] as const,
  /** Settings → Sign-in: whether sign-in is on, and the Owner's Passkeys. */
  signIn: ['sign-in'] as const,
  consentRequest: (params: Record<string, string | undefined>) => ['consent-request', params] as const,
  /** Login state; gates the whole app (AuthGate in src/components/app-shell.tsx). */
  /** Every Events Story key; invalidating it refreshes the open run, past runs, weeks and days. */
  eventsStory: ['events-story'] as const,
  eventsStoryRuns: (page?: number, pageSize?: number) => {
    if (page !== undefined && pageSize !== undefined) return ['events-story', 'runs', page, pageSize] as const
    return ['events-story', 'runs'] as const
  },
  eventsStoryOpenRun: ['events-story', 'open'] as const,
  eventsStoryRun: (id: number) => ['events-story', 'run', id] as const,
  eventsStoryPrepare: ['events-story', 'prepare'] as const,
  eventsStoryPrepareFor: (week: string, postDate?: string) =>
    ['events-story', 'prepare', week, postDate ?? 'default'] as const,
  eventsStoryWeeks: ['events-story', 'weeks'] as const,
  eventsStoryDay: (date: string) => ['events-story', 'day', date] as const,
  nonMembers: (groupId?: string | number, search?: string) => {
    if (groupId === undefined) return ['nonMembers'] as const
    if (search !== undefined) return ['nonMembers', String(groupId), search] as const
    return ['nonMembers', String(groupId)] as const
  },
  // Devotions. Kept on the keys the screens used before the factories (src/lib/queries/devotions.ts).
  devotions: ['devotions'] as const,
  /** Devotion History; under 'devotions' so every devotion write refreshes it. */
  devotionHistory: ['devotions', 'history'] as const,
  /** One devotion; with no id, the prefix of every devotion detail. */
  devotion: (id?: string | number) => {
    if (id !== undefined) return ['devotion', String(id)] as const
    return ['devotion'] as const
  },
  devotionNextNumber: ['devotion-next-number'] as const,
  devotionMonths: ['devotion-months'] as const,
  devotionStats: ['devotion-stats'] as const,
  devotionAudit: ['devotion-audit'] as const,
  devotionChainRepairs: ['devotion-audit', 'chain-repairs'] as const,
  devotionBackfill: ['devotion-backfill'] as const,
  devotionChain: (numbers?: number[]) => {
    if (numbers !== undefined) return ['devotion-chain', numbers.join(',')] as const
    return ['devotion-chain'] as const
  },
  devotionChainAudit: (id: string | number) => ['devotion-chain-audit', String(id)] as const,
  devotionSwapCheck: (id: number, targetId: number) => ['devotion-swap-check', id, targetId] as const,
  scriptureLookup: (search?: string, includeRevisits = false) => {
    if (search !== undefined) return ['scripture-lookup', search, includeRevisits] as const
    return ['scripture-lookup'] as const
  },
  scriptureDuplicates: ['scripture-duplicates'] as const,
  passagesPool: (filter?: 'all' | 'available' | 'used' | 'search-index') => {
    if (filter !== undefined) return ['passages-pool', filter] as const
    return ['passages-pool'] as const
  },
  scanDrafts: ['scan-drafts'] as const,
  scanDraft: (id: string | number) => ['scan-drafts', String(id)] as const,
  tylerPrevious: ['tyler-previous'] as const,
  gwendolynDevotions: (search?: string, status?: string, page?: number, size?: number | 'all') => {
    if (search !== undefined || status !== undefined) {
      return ['gwendolynDevotions', search ?? '', status ?? '', page ?? 1, size ?? 25] as const
    }
    return ['gwendolynDevotions'] as const
  },
  gwendolynDevotional: (id: string | number) => ['gwendolynDevotional', Number(id)] as const,
  // Calendar (src/lib/queries/calendar.ts). Every synced-events read starts with 'calendar-events',
  // so invalidating calendarEvents() after a sync refreshes the page and the palette's index.
  calendarEvents: (days?: number) => {
    if (days !== undefined) return ['calendar-events', days] as const
    return ['calendar-events'] as const
  },
  calendarEventsSearchIndex: (days: number) => ['calendar-events', days, 'search-index'] as const,
  /** Event Types (Settings → Calendar); a change also invalidates calendarEvents(), which carries each event's type. */
  eventTypes: ['event-types'] as const,
  /** One month's print page; with no year and month, the prefix of every month. */
  calendarPrintPage: (year?: number, month?: number) => {
    if (year !== undefined && month !== undefined) return ['calendarPrintPage', year, month] as const
    return ['calendarPrintPage'] as const
  },
  calendarPrintDefaultSchedule: ['calendarPrintDefaultSchedule'] as const,
  // The palette's list of printable months, keyed by the current month so it rolls forward.
  calendarPrintMonthsSearchIndex: (year: number, month: number) => ['calendar-print-months', year, month] as const,
  calendarPrintHistory: ['calendarPrintHistory'] as const,
  /** One year-copy preview; with no years, the prefix of every preview. */
  calendarPrintYearCopyPreview: (from?: number, to?: number) => {
    if (from !== undefined && to !== undefined) return ['calendarPrintYearCopyPreview', from, to] as const
    return ['calendarPrintYearCopyPreview'] as const
  },
  rsvpLists: (archived?: boolean) => {
    if (archived !== undefined) return ['rsvpLists', archived] as const
    return ['rsvpLists'] as const
  },
  rsvpList: (id: number | string) => ['rsvpList', String(id)] as const,
  rsvpListContext: (id: number | string) => ['rsvpListContext', String(id)] as const,
  rsvpCalendarEvents: ['rsvpCalendarEvents'] as const,
  rsvpNonEntries: (listId: number | string, search?: string) => {
    if (search !== undefined) return ['rsvpNonEntries', String(listId), search] as const
    return ['rsvpNonEntries', String(listId)] as const
  },
  /** Every Specials key (lists, details, by-person, repeat warnings) starts with this. */
  specials: ['specials'] as const,
  specialsList: (filter?: object) => {
    if (filter !== undefined) return ['specials', 'list', filter] as const
    return ['specials', 'list'] as const
  },
  special: (id: number | string) => ['specials', 'detail', String(id)] as const,
  specialsByPerson: (personId?: number | string) => {
    if (personId !== undefined) return ['specials', 'by-person', String(personId)] as const
    return ['specials', 'by-person'] as const
  },
  specialRepeatWarnings: (input: object) => ['specials', 'repeat-warnings', input] as const,
  /** Special Music History (docs/adr/0047); under 'specials' so every Specials write refreshes it. */
  specialMusicHistory: ['specials', 'history'] as const,
  // Hymns read by the Specials song picker; under 'hymns' so a hymns invalidation reaches them.
  // The command palette's hymns index reads the same rows under the same key.
  hymnsAll: ['hymns', 'all'] as const,
  hymnById: (hymnId: number | string) => ['hymns', 'by-id', String(hymnId)] as const,
  sermons: ['sermons'] as const,
  sermon: (id: string | number) => ['sermons', 'detail', String(id)] as const,
  sermonSeries: ['sermons', 'series'] as const,
  quotes: ['quotes'] as const,
  quote: (id: string | number) => ['quote', String(id)] as const,
  quoteSearches: ['quotes', 'searches'] as const,
  quoteSearch: (id: string | number) => ['quotes', 'search', String(id)] as const,
  hymnSearches: ['hymns', 'searches'] as const,
  hymnSearch: (id: string | number) => ['hymns', 'search', String(id)] as const,
  // Attendance, Sunday School stats and Fill America (src/lib/queries/attendance.ts, sunday-school.ts,
  // fill-america.ts). With no arguments each function returns the prefix every variant shares, for
  // invalidation.
  serviceTimes: (includeInactive?: boolean) => {
    if (includeInactive !== undefined) return ['serviceTimes', includeInactive] as const
    return ['serviceTimes'] as const
  },
  /** `serviceTimeId` null is every service time; leave it out for the prefix of every records query. */
  attendanceRecords: (serviceTimeId?: number | null, from?: string, to?: string) => {
    if (serviceTimeId !== undefined) return ['attendanceRecords', serviceTimeId ?? 'all', from ?? '', to ?? ''] as const
    return ['attendanceRecords'] as const
  },
  attendanceSeries: (metric?: string, serviceTimeId?: string, from?: string, to?: string) => {
    if (metric !== undefined) return ['attendanceSeries', metric, serviceTimeId ?? 'all', from ?? '', to ?? ''] as const
    return ['attendanceSeries'] as const
  },
  attendanceSummary: (serviceTimeId?: string) => {
    if (serviceTimeId !== undefined) return ['attendanceSummary', serviceTimeId] as const
    return ['attendanceSummary'] as const
  },
  attendanceRecorders: ['attendanceRecorders'] as const,
  attendanceConfig: ['attendanceConfig'] as const,
  attendanceRecordHistory: (recordId?: number | string) => {
    if (recordId !== undefined) return ['attendanceRecordHistory', Number(recordId)] as const
    return ['attendanceRecordHistory'] as const
  },
  sundaySchoolDepartments: (includeInactive?: boolean) => {
    if (includeInactive !== undefined) return ['sundaySchoolDepartments', includeInactive] as const
    return ['sundaySchoolDepartments'] as const
  },
  sundaySchoolYears: ['sundaySchoolYears'] as const,
  sundaySchoolGrid: (year?: number, quarter?: number) => {
    if (year !== undefined && quarter !== undefined) return ['sundaySchoolGrid', year, quarter] as const
    return ['sundaySchoolGrid'] as const
  },
  sundaySchoolSeries: (metric?: string, departmentId?: string, from?: string, to?: string) => {
    if (metric !== undefined)
      return ['sundaySchoolSeries', metric, departmentId ?? 'all', from ?? '', to ?? ''] as const
    return ['sundaySchoolSeries'] as const
  },
  sundaySchoolSummary: (departmentId?: string) => {
    if (departmentId !== undefined) return ['sundaySchoolSummary', departmentId] as const
    return ['sundaySchoolSummary'] as const
  },
  fillAmericaHouseholds: (includeInactive?: boolean) => {
    if (includeInactive !== undefined) return ['fillAmericaHouseholds', includeInactive] as const
    return ['fillAmericaHouseholds'] as const
  },
  fillAmericaCampaigns: ['fillAmericaCampaigns'] as const,
  fillAmericaNonReporters: (campaignId?: number, weekNo?: number) => {
    if (campaignId !== undefined) return ['fillAmericaNonReporters', campaignId, weekNo] as const
    return ['fillAmericaNonReporters'] as const
  },
  fillAmericaCampaign: (id?: string | number) => {
    if (id !== undefined) return ['fillAmericaCampaign', String(id)] as const
    return ['fillAmericaCampaign'] as const
  },
  fillAmericaSeries: (metric?: string, householdId?: string, season?: string, from?: string, to?: string) => {
    if (metric !== undefined) {
      return ['fillAmericaSeries', metric, householdId ?? 'all', season ?? 'all', from ?? '', to ?? ''] as const
    }
    return ['fillAmericaSeries'] as const
  },
  fillAmericaSummary: (householdId?: string) => {
    if (householdId !== undefined) return ['fillAmericaSummary', householdId] as const
    return ['fillAmericaSummary'] as const
  },
  fillAmericaLeaderboard: (scope?: 'household' | 'effort', season?: string, from?: string, to?: string) => {
    if (scope !== undefined) return ['fillAmericaLeaderboard', scope, season ?? 'all', from ?? '', to ?? ''] as const
    return ['fillAmericaLeaderboard'] as const
  },
  // Prayer sheet (src/lib/queries/prayer-sheet.ts). prayerSheetEditionsAll is the prefix of every
  // editions page and the palette's index; invalidate it after an edition is added, changed or removed.
  prayerSheetEditionsAll: ['prayerSheetEditions'] as const,
  prayerSheetEditions: (page?: number, year?: number, search?: string, pageSize?: number) =>
    ['prayerSheetEditions', page ?? 1, year ?? 0, search ?? '', pageSize ?? 25] as const,
  prayerSheetEditionsSearchIndex: ['prayerSheetEditions', 'search-index'] as const,
  prayerSheetEditionYears: ['prayerSheetEditionYears'] as const,
  prayerSheetEdition: (id: number | string) => ['prayerSheetEdition', Number(id)] as const,
  prayerSheetSettings: ['prayerSheetSettings'] as const,
  prayerSheetMinistryItems: ['prayerSheetMinistryItems'] as const,
}
