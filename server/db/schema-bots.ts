import {sql} from 'drizzle-orm'
import {index, integer, sqliteTable, text} from 'drizzle-orm/sqlite-core'

// A Bot is an outside AI signed in to Central Flock through MCP (CONTEXT.md → Bot; the screens call
// the feature "the Shepherd's Assistant"). The reverse of a Connection (schema-connections.ts).
// Design: plans/central-flock-mcp.md.
//
// One row per OAuth client. A client registers itself (dynamic client registration) and is a Bot
// once it has been approved on the consent screen (`approvedAt`). Switching it off in Settings sets
// `switchedOffAt` and deletes its tokens; approving it again switches it back on.
export const bots = sqliteTable('bots', {
  // The OAuth client_id we issued at registration.
  id: text('id').primaryKey(),
  // The client's own name (client_name), e.g. "Grok".
  name: text('name').notNull(),
  // JSON array of the exact redirect URIs it registered.
  redirectUris: text('redirect_uris').notNull(),
  // SHA-256 of its client secret, for a confidential client; null for a public (PKCE-only) one.
  secretHash: text('secret_hash'),
  // JSON array of the Area ids approved on the consent screen; null until first approved.
  areas: text('areas'),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  approvedAt: text('approved_at'),
  lastUsedAt: text('last_used_at'),
  switchedOffAt: text('switched_off_at'),
})

// Authorization codes, access tokens and refresh tokens, stored only as SHA-256 hashes. An access
// token lasts an hour; a refresh token is replaced on every use and lapses after 90 days unused.
export const botTokens = sqliteTable(
  'bot_tokens',
  {
    hash: text('hash').primaryKey(),
    botId: text('bot_id')
      .notNull()
      .references(() => bots.id, {onDelete: 'cascade'}),
    kind: text('kind', {enum: ['code', 'access', 'refresh']}).notNull(),
    // JSON array of the Area ids this token may use.
    areas: text('areas').notNull(),
    expiresAt: integer('expires_at').notNull(), // epoch ms
    // Codes only: the PKCE challenge and the redirect URI they were issued for.
    codeChallenge: text('code_challenge'),
    redirectUri: text('redirect_uri'),
    createdAt: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
  },
  (t) => [index('bot_tokens_bot_id_idx').on(t.botId)],
)

// A Bot's activity list (plans/central-flock-mcp.md decision 29): one row per change a Bot made through
// an MCP tool, in plain words with a link to what it changed. Reads are not recorded. Shown per Bot on
// Settings → the Shepherd's Assistant, newest first.
export const botActivity = sqliteTable(
  'bot_activity',
  {
    id: integer('id').primaryKey({autoIncrement: true}),
    botId: text('bot_id')
      .notNull()
      .references(() => bots.id, {onDelete: 'cascade'}),
    // The MCP tool that made the change, e.g. "update_calendar_event".
    tool: text('tool').notNull(),
    // What changed, in plain words: "Moved Youth Saturation from Sat Jan 16 to Sat Jan 9".
    description: text('description').notNull(),
    // An app path to what changed ("/special-music/62"), or null when there is nothing to open.
    link: text('link'),
    createdAt: text('created_at')
      .default(sql`(datetime('now'))`)
      .notNull(),
  },
  (t) => [index('bot_activity_bot_id_idx').on(t.botId, t.id)],
)
