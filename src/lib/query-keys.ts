export const queryKeys = {
  home: ['home'] as const,
  usageRecents: ['usage', 'recents'] as const,
  stats: ['stats'] as const,
  statsOverTime: ['stats-over-time'] as const,
  people: ['people'] as const,
  duplicates: ['duplicates'] as const,
  person: (id: string | number) => ['person', String(id)] as const,
  groups: ['groups'] as const,
  group: (id: string | number) => ['group', String(id)] as const,
  messages: (search?: string) => {
    if (search !== undefined) return ['messages', search] as const
    return ['messages'] as const
  },
  message: (id: string | number) => ['message', String(id)] as const,
  drafts: (search?: string) => {
    if (search !== undefined) return ['drafts', search] as const
    return ['drafts'] as const
  },
  draft: (id: number) => ['draft', id] as const,
  templates: (search?: string) => {
    if (search !== undefined) return ['templates', search] as const
    return ['templates'] as const
  },
  template: (id: number) => ['template', id] as const,
  globalVariables: (search?: string) => {
    if (search !== undefined) return ['globalVariables', search] as const
    return ['globalVariables'] as const
  },
  globalVariable: (id: number) => ['globalVariable', id] as const,
  settings: ['settings'] as const,
  connections: ['connections'] as const,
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
  nonMembers: (groupId: string | number, search?: string) => {
    if (search !== undefined) return ['nonMembers', String(groupId), search] as const
    return ['nonMembers', String(groupId)] as const
  },
  // Devotions. Kept on the keys the screens used before the factories (src/lib/queries/devotions.ts).
  devotions: ['devotions'] as const,
  /** One devotion; with no id, the prefix of every devotion detail. */
  devotion: (id?: string | number) => {
    if (id !== undefined) return ['devotion', String(id)] as const
    return ['devotion'] as const
  },
  devotionNextNumber: ['devotion-next-number'] as const,
  devotionMonths: ['devotion-months'] as const,
  devotionStats: ['devotion-stats'] as const,
  devotionAudit: ['devotion-audit'] as const,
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
  /** One month's print page; with no year and month, the prefix of every month. */
  calendarPrintPage: (year?: number, month?: number) => {
    if (year !== undefined && month !== undefined) return ['calendarPrintPage', year, month] as const
    return ['calendarPrintPage'] as const
  },
  calendarPrintDefaultSchedule: ['calendarPrintDefaultSchedule'] as const,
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
  serviceTimes: (includeInactive: boolean) => ['serviceTimes', includeInactive] as const,
  attendanceRecords: (serviceTimeId: number | null, from?: string, to?: string) =>
    ['attendanceRecords', serviceTimeId ?? 'all', from ?? '', to ?? ''] as const,
  attendanceSeries: (metric: string, serviceTimeId: string, from?: string, to?: string) =>
    ['attendanceSeries', metric, serviceTimeId, from ?? '', to ?? ''] as const,
  attendanceSummary: (serviceTimeId: string) => ['attendanceSummary', serviceTimeId] as const,
  attendanceRecorders: ['attendanceRecorders'] as const,
  attendanceConfig: ['attendanceConfig'] as const,
  attendanceRecordHistory: (recordId: number) => ['attendanceRecordHistory', recordId] as const,
  sundaySchoolDepartments: (includeInactive: boolean) => ['sundaySchoolDepartments', includeInactive] as const,
  sundaySchoolYears: ['sundaySchoolYears'] as const,
  sundaySchoolGrid: (year: number, quarter: number) => ['sundaySchoolGrid', year, quarter] as const,
  sundaySchoolSeries: (metric: string, departmentId: string, from?: string, to?: string) =>
    ['sundaySchoolSeries', metric, departmentId, from ?? '', to ?? ''] as const,
  sundaySchoolSummary: (departmentId: string) => ['sundaySchoolSummary', departmentId] as const,
  fillAmericaHouseholds: (includeInactive: boolean) => ['fillAmericaHouseholds', includeInactive] as const,
  fillAmericaCampaigns: ['fillAmericaCampaigns'] as const,
  fillAmericaCampaign: (id: string | number) => ['fillAmericaCampaign', String(id)] as const,
  fillAmericaSeries: (metric: string, householdId: string, season: string, from?: string, to?: string) =>
    ['fillAmericaSeries', metric, householdId, season, from ?? '', to ?? ''] as const,
  fillAmericaSummary: (householdId: string) => ['fillAmericaSummary', householdId] as const,
  fillAmericaLeaderboard: (scope: string, season: string, from?: string, to?: string) =>
    ['fillAmericaLeaderboard', scope, season, from ?? '', to ?? ''] as const,
  // Prayer sheet (src/lib/queries/prayer-sheet.ts). prayerSheetEditionsAll is the prefix of every
  // editions page and the palette's index; invalidate it after an edition is added, changed or removed.
  prayerSheetEditionsAll: ['prayerSheetEditions'] as const,
  prayerSheetEditions: (page?: number, year?: number, search?: string) =>
    ['prayerSheetEditions', page ?? 1, year ?? 0, search ?? ''] as const,
  prayerSheetEditionsSearchIndex: ['prayerSheetEditions', 'search-index'] as const,
  prayerSheetEditionYears: ['prayerSheetEditionYears'] as const,
  prayerSheetEdition: (id: number | string) => ['prayerSheetEdition', Number(id)] as const,
  prayerSheetSettings: ['prayerSheetSettings'] as const,
  prayerSheetMinistryItems: ['prayerSheetMinistryItems'] as const,
}
