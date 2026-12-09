import {sql} from 'drizzle-orm'
import {integer, sqliteTable, text} from 'drizzle-orm/sqlite-core'

// How the Owner signs in (CONTEXT.md → Sign-in; ADR 0046; plans/passkey-sign-in.md). One Owner per
// instance, so there is no users table: every Passkey signs in as the Owner.

// A Passkey: a WebAuthn credential kept by an authenticator (iCloud Keychain, Bitwarden, …).
export const passkeys = sqliteTable('passkeys', {
  // The credential ID the authenticator chose, base64url.
  id: text('id').primaryKey(),
  // The COSE public key, base64url.
  publicKey: text('public_key').notNull(),
  // The signature counter last reported (0 for authenticators that don't count, such as synced ones).
  counter: integer('counter').notNull().default(0),
  // JSON array of transports the browser reported ("internal", "hybrid", …), passed back as hints.
  transports: text('transports'),
  // The authenticator's AAGUID, which names its provider; all zeros when it doesn't say.
  aaguid: text('aaguid'),
  // Where it is kept ("iCloud Keychain", "Bitwarden"); renamable.
  name: text('name').notNull(),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
  lastUsedAt: text('last_used_at'),
})

// The Sign-in Code emailed to the Owner, stored only as an HMAC. At most one is live: sending a new
// one deletes the rest.
export const signInCodes = sqliteTable('sign_in_codes', {
  id: integer('id').primaryKey({autoIncrement: true}),
  codeHash: text('code_hash').notNull(),
  // ms since the epoch.
  expiresAt: integer('expires_at').notNull(),
  // Wrong guesses so far.
  attempts: integer('attempts').notNull().default(0),
  createdAt: text('created_at')
    .default(sql`(datetime('now'))`)
    .notNull(),
})

// One row (id 1). Every session cookie carries the session generation it was issued under; bumping
// it ("Sign out everywhere", or removing a Passkey) ends every older session at once.
export const signInState = sqliteTable('sign_in_state', {
  id: integer('id').primaryKey(),
  sessionGeneration: integer('session_generation').notNull().default(0),
})
