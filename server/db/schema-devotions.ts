import {sql} from 'drizzle-orm'
import {blob, integer, sqliteTable, text} from 'drizzle-orm/sqlite-core'

export const gwendolynDevotions = sqliteTable('gwendolyn_devotions', {
  id: integer('id').primaryKey({autoIncrement: true}),
  date: text('date').notNull(),
  title: text('title').notNull(),
  blocks: text('blocks').notNull(),
  hashtags: text('hashtags').notNull().default(''),
  rawInput: text('raw_input'),
  status: text('status', {
    enum: ['received', 'producing', 'waiting_for_approval', 'ready_to_upload', 'done'],
  })
    .notNull()
    .default('received'),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updatedAt: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const scanDrafts = sqliteTable('scan_drafts', {
  id: integer('id').primaryKey({autoIncrement: true}),
  month: text('month').notNull(),
  year: integer('year').notNull(),
  data: text('data').notNull(),
  imagePath: text('image_path'),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const devotions = sqliteTable('devotions', {
  id: integer('id').primaryKey({autoIncrement: true}),
  date: text('date').notNull(),
  number: integer('number').notNull().unique(),
  devotionType: text('devotion_type', {enum: ['original', 'favorite', 'guest', 'revisit']}).notNull(),
  subcode: text('subcode'),
  guestSpeaker: text('guest_speaker'),
  guestNumber: integer('guest_number'),
  referencedDevotions: text('referenced_devotions'),
  bibleReference: text('bible_reference'),
  songName: text('song_name'),
  title: text('title'),
  talkingPoints: text('talking_points'),
  youtubeDescription: text('youtube_description'),
  facebookDescription: text('facebook_description'),
  podcastDescription: text('podcast_description'),
  produced: integer('produced', {mode: 'boolean'}).default(false).notNull(),
  rendered: integer('rendered', {mode: 'boolean'}).default(false).notNull(),
  youtube: integer('youtube', {mode: 'boolean'}).default(false).notNull(),
  facebookInstagram: integer('facebook_instagram', {mode: 'boolean'}).default(false).notNull(),
  podcast: integer('podcast', {mode: 'boolean'}).default(false).notNull(),
  notes: text('notes'),
  flagged: integer('flagged', {mode: 'boolean'}).default(false).notNull(),
  chainIgnores: text('chain_ignores'),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  updatedAt: text('updated_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

export const generatedPassages = sqliteTable('generated_passages', {
  id: integer('id').primaryKey({autoIncrement: true}),
  title: text('title').notNull(),
  bibleReference: text('bible_reference').notNull(),
  talkingPoints: text('talking_points').notNull(),
  notes: text('notes'),
  // The day it was written for (YYYY-MM-DD): scan auto-fill puts it on that day's devotion first.
  // Null reads the date from a "Planned for …" line in the notes; '' is a date cleared by hand
  // (server/lib/planned-date.ts).
  plannedDate: text('planned_date'),
  subcode: text('subcode'),
  recorded: integer('recorded', {mode: 'boolean'}).default(false).notNull(),
  used: integer('used', {mode: 'boolean'}).default(false).notNull(),
  devotionId: integer('devotion_id').references(() => devotions.id, {onDelete: 'set null'}),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  usedAt: text('used_at'),
  // Where the Passage came from (plans/central-flock-mcp.md decision 11): a Bot ('grok'), the in-app
  // generator ('claude') or typed in by hand ('manual'). Rows from before the column are 'claude'.
  source: text('source', {enum: ['grok', 'claude', 'manual']})
    .default('claude')
    .notNull(),
  // What the add tool found when the Passage was added (decisions 7 and 9): JSON PassageWarning[].
  // Scan auto-fill skips a Passage with any, so it is only ever used by choosing it.
  warnings: text('warnings').default('[]').notNull(),
})

// Devotion History (plans/central-flock-mcp.md decision 37): one linear timeline of Changes for every
// devotion, like Special Music's. A Change stores the before-and-after rows of only the devotions it
// touched, gzipped JSON; see server/services/devotion-history.ts.
export const devotionChanges = sqliteTable('devotion_changes', {
  id: integer('id').primaryKey({autoIncrement: true}),
  description: text('description').notNull(),
  rows: blob('rows', {mode: 'buffer'}).notNull(),
  undone: integer('undone', {mode: 'boolean'}).notNull().default(false),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})
