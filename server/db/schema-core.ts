import {sql} from 'drizzle-orm'
import {integer, primaryKey, sqliteTable, text, uniqueIndex} from 'drizzle-orm/sqlite-core'

export const people = sqliteTable('people', {
  id: integer('id').primaryKey({autoIncrement: true}),
  firstName: text('first_name'),
  lastName: text('last_name'),
  phoneNumber: text('phone_number').unique(),
  phoneDisplay: text('phone_display'),
  status: text('status', {enum: ['active', 'inactive', 'do_not_contact']})
    .default('active')
    .notNull(),
  birthMonth: integer('birth_month'),
  birthDay: integer('birth_day'),
  birthYear: integer('birth_year'),
  anniversaryMonth: integer('anniversary_month'),
  anniversaryDay: integer('anniversary_day'),
  anniversaryYear: integer('anniversary_year'),
  notes: text('notes'),
  // When true, schedules render this person as just their first name
  // ("Madeline" instead of "Madeline Turner"). Can be overridden per cell
  // via special_music_performers.display_first_name_only.
  displayFirstNameOnly: integer('display_first_name_only', {mode: 'boolean'}).notNull().default(false),
  // Drives the Fair Booth day-header coverage color. Intentionally person-level
  // (stable across years); see docs/adr/0009-fair-booth-schedule.md.
  isHispanic: integer('is_hispanic', {mode: 'boolean'}).notNull().default(false),
  // Marks someone who preaches, so the Sermon speaker picker offers only them rather than the
  // whole contact list. Person-level and stable; a guest evangelist keeps the flag between visits.
  isPreacher: integer('is_preacher', {mode: 'boolean'}).notNull().default(false),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updatedAt: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const groups = sqliteTable('groups', {
  id: integer('id').primaryKey({autoIncrement: true}),
  name: text('name').notNull().unique(),
  description: text('description'),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updatedAt: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const peopleGroups = sqliteTable(
  'people_groups',
  {
    personId: integer('person_id')
      .notNull()
      .references(() => people.id, {onDelete: 'cascade'}),
    groupId: integer('group_id')
      .notNull()
      .references(() => groups.id, {onDelete: 'cascade'}),
  },
  (table) => [primaryKey({columns: [table.personId, table.groupId]})],
)

export const messageGroups = sqliteTable(
  'message_groups',
  {
    messageId: integer('message_id')
      .notNull()
      .references(() => messages.id, {onDelete: 'cascade'}),
    groupId: integer('group_id')
      .notNull()
      .references(() => groups.id, {onDelete: 'cascade'}),
  },
  (table) => [primaryKey({columns: [table.messageId, table.groupId]})],
)

export const draftGroups = sqliteTable(
  'draft_groups',
  {
    draftId: integer('draft_id')
      .notNull()
      .references(() => drafts.id, {onDelete: 'cascade'}),
    groupId: integer('group_id')
      .notNull()
      .references(() => groups.id, {onDelete: 'cascade'}),
  },
  (table) => [primaryKey({columns: [table.draftId, table.groupId]})],
)

export const messages = sqliteTable('messages', {
  id: integer('id').primaryKey({autoIncrement: true}),
  content: text('content').notNull(),
  renderedPreview: text('rendered_preview'),
  totalRecipients: integer('total_recipients').notNull(),
  sentCount: integer('sent_count').default(0).notNull(),
  failedCount: integer('failed_count').default(0).notNull(),
  skippedCount: integer('skipped_count').default(0).notNull(),
  status: text('status', {
    enum: ['pending', 'scheduled', 'past_due', 'sending', 'completed', 'cancelled'],
  }).notNull(),
  batchSize: integer('batch_size').default(1).notNull(),
  batchDelayMs: integer('batch_delay_ms').default(5000).notNull(),
  scheduledAt: text('scheduled_at'),
  templateState: text('template_state'),
  rsvpListId: integer('rsvp_list_id').references(() => rsvpLists.id, {onDelete: 'set null'}),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  completedAt: text('completed_at'),
  source: text('source', {enum: ['manual', 'birthday_scheduler', 'fair_booth_reminder']})
    .default('manual')
    .notNull(),
})

export const drafts = sqliteTable('drafts', {
  id: integer('id').primaryKey({autoIncrement: true}),
  name: text('name'),
  content: text('content').default('').notNull(),
  recipientMode: text('recipient_mode', {enum: ['group', 'individual']})
    .default('group')
    .notNull(),
  selectedIndividualIds: text('selected_individual_ids'),
  excludeIds: text('exclude_ids'),
  batchSize: integer('batch_size').default(1).notNull(),
  batchDelayMs: integer('batch_delay_ms').default(5000).notNull(),
  scheduledAt: text('scheduled_at'),
  templateState: text('template_state'),
  rsvpListId: integer('rsvp_list_id').references(() => rsvpLists.id, {onDelete: 'set null'}),
  // A Fill America reminder put back as a draft (cancelled, or saved from one) keeps its Campaign
  // Week, so sending it again still skips households that have reported. No foreign key: the
  // Fill America schema builds on this file; a week that's gone is ignored when it sends.
  fillAmericaWeekId: integer('fill_america_week_id'),
  // The Bot that last started or edited this Draft (plans/central-flock-mcp.md decision 29), shown as a
  // "from <Bot>" badge. A name, not a reference, so the badge outlives the Bot.
  botName: text('bot_name'),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updatedAt: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const templates = sqliteTable('templates', {
  id: integer('id').primaryKey({autoIncrement: true}),
  name: text('name').notNull(),
  content: text('content').default('').notNull(),
  customVariables: text('custom_variables'),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updatedAt: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const globalVariables = sqliteTable('global_variables', {
  id: integer('id').primaryKey({autoIncrement: true}),
  name: text('name').notNull().unique(),
  value: text('value').notNull(),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updatedAt: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const birthdayMessagesSent = sqliteTable('birthday_messages_sent', {
  id: integer('id').primaryKey({autoIncrement: true}),
  personId: integer('person_id')
    .notNull()
    .references(() => people.id, {onDelete: 'cascade'}),
  type: text('type', {
    enum: [
      'birthday',
      'pre_3',
      'pre_7',
      'pre_10',
      'anniversary',
      'anniversary_pre_3',
      'anniversary_pre_7',
      'anniversary_pre_10',
    ],
  }).notNull(),
  year: integer('year').notNull(),
  sentAt: text('sent_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const dismissedContacts = sqliteTable('dismissed_contacts', {
  id: integer('id').primaryKey({autoIncrement: true}),
  contactId: text('contact_id').notNull().unique(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  dismissedAt: text('dismissed_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const messageRecipients = sqliteTable('message_recipients', {
  id: integer('id').primaryKey({autoIncrement: true}),
  messageId: integer('message_id')
    .notNull()
    .references(() => messages.id, {onDelete: 'cascade'}),
  personId: integer('person_id')
    .notNull()
    .references(() => people.id),
  renderedContent: text('rendered_content'),
  status: text('status', {enum: ['pending', 'sent', 'failed', 'skipped']})
    .default('pending')
    .notNull(),
  errorMessage: text('error_message'),
  sentAt: text('sent_at'),
})

// A Pin: a page of the app kept on Home (CONTEXT.md → Pin, ADR 0048). It stores the page's address
// (path and search), not a record, so nothing cascades into it.
export const pins = sqliteTable('pins', {
  id: integer('id').primaryKey({autoIncrement: true}),
  // The page's address inside the app: a path starting with "/", with its search string.
  path: text('path').notNull().unique(),
  label: text('label').notNull(),
  position: integer('position').notNull(),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const calendarEvents = sqliteTable(
  'calendar_events',
  {
    id: integer('id').primaryKey({autoIncrement: true}),
    eventUid: text('event_uid').notNull(),
    title: text('title').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    allDay: integer('all_day', {mode: 'boolean'}).default(false).notNull(),
    location: text('location'),
    calendarName: text('calendar_name').notNull(),
    recurring: integer('recurring', {mode: 'boolean'}).default(false).notNull(),
  },
  // Non-recurring events have a stable, unique event_uid; RSVP lists link by it.
  // Recurring events share one uid across occurrences, so the guarantee is scoped.
  (t) => [
    uniqueIndex('calendar_events_uid_nonrecurring_uniq')
      .on(t.eventUid)
      .where(sql`${t.recurring} = 0`),
  ],
)

// Event Types: Central Flock's own labels for synced calendar events (Out, Youth, Service…), since one
// Mac calendar can hold everything. A type matches an event when one of its keywords is a whole word of
// the title; types are tried in sort order. The synced rows are rebuilt on every sync, so types live
// here and a hand-picked type is kept by event_uid (like RSVP lists, ADR 0013).
export const eventTypes = sqliteTable('event_types', {
  id: integer('id').primaryKey({autoIncrement: true}),
  name: text('name').notNull(),
  color: text('color').notNull(),
  // JSON string[] of title words, matched case-insensitively as whole words.
  keywords: text('keywords').notNull().default('[]'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

// A type picked by hand for one event (every occurrence, for a repeating event, which shares its uid).
// A null type means "no type", overriding any keyword match.
export const calendarEventTypePicks = sqliteTable('calendar_event_type_picks', {
  eventUid: text('event_uid').primaryKey(),
  eventTypeId: integer('event_type_id').references(() => eventTypes.id, {onDelete: 'cascade'}),
})

export const rsvpLists = sqliteTable('rsvp_lists', {
  id: integer('id').primaryKey({autoIncrement: true}),
  name: text('name').notNull(),
  // Stable Calendar.app event_uid, not the churny autoincrement id — resolved by join
  // at read time. Plain column (no FK): the value must survive sync rebuilds and
  // events leaving the sync window. See docs/adr/0013-rsvp-event-link-by-uid.md.
  calendarEventUid: text('calendar_event_uid'),
  standaloneTitle: text('standalone_title'),
  standaloneDate: text('standalone_date'),
  standaloneTime: text('standalone_time'),
  standaloneEndTime: text('standalone_end_time'),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updatedAt: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const rsvpEntries = sqliteTable(
  'rsvp_entries',
  {
    id: integer('id').primaryKey({autoIncrement: true}),
    rsvpListId: integer('rsvp_list_id')
      .notNull()
      .references(() => rsvpLists.id, {onDelete: 'cascade'}),
    personId: integer('person_id')
      .notNull()
      .references(() => people.id, {onDelete: 'cascade'}),
    status: text('status', {enum: ['yes', 'no', 'maybe', 'no_response']})
      .default('no_response')
      .notNull(),
    headcount: integer('headcount'),
    note: text('note'),
    publicToken: text('public_token').unique(),
    respondedAt: text('responded_at'),
    createdAt: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
    updatedAt: text('updated_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
  },
  (t) => [uniqueIndex('rsvp_entries_list_person_uniq').on(t.rsvpListId, t.personId)],
)
