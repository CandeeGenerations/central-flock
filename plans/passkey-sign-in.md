# Passkey sign-in

Status: **Design settled 2026-12-09. PR 1 (Settings redesign) merged as #115; PR 2 (passkeys) open as #116.**

## Goal

Sign in with Face ID, Touch ID or Bitwarden instead of typing the shared password, and remove the
password. Decided in [ADR 0046](../docs/adr/0046-passkeys-and-sign-in-codes-replace-the-password.md).
Terms (**Owner**, **Passkey**, **Sign-in Code**) are in [CONTEXT.md](../CONTEXT.md) → Sign-in.

## What exists today

- **Login:** `POST /api/auth/login {password}` (`server/start/auth.ts`, route files
  `src/routes/api/auth.*.ts`) checks `AUTH_PASSWORD_HASH` with bcrypt and sets an HttpOnly,
  SameSite=Strict `token` cookie holding a JWT (`{authenticated: true}`, `JWT_EXPIRY`, default 7d).
  Rate limit: 5 a minute, one bucket for everyone (Railway's proxy hides the client IP).
- **Check:** `sessionTokenValid` (`server/middleware/auth.ts`), used by the global server-function
  middleware (`src/start.ts`), the CSV routes and the OAuth consent page (`oauth.authorize.tsx`).
- **Auth off:** `authEnabled = !!AUTH_PASSWORD_HASH && !!JWT_SECRET`. PR environments delete both
  (`server/lib/preview-env.ts`); staging keeps its login.
- **Login page:** `src/pages/login-page.tsx` (one password field).
- **Settings:** `/settings` is one column of cards (`src/pages/settings-page.tsx`).
- **No email sending** anywhere in the app.

## Decisions

1. **One Owner per instance.** Each church runs its own deployment. No users table; every Passkey
   signs in as the Owner. `passkeys` rows carry no owner column (a later multi-user change would add
   one).
2. **Passkeys + Sign-in Codes, no password.** `AUTH_PASSWORD_HASH`, bcrypt and the password route
   are removed.
3. **Any number of Passkeys**, named for where they are kept: "iCloud Keychain", "Bitwarden", from
   the authenticator's AAGUID where known, else the device/browser; renamable. Discoverable
   credentials (`residentKey: 'required'`), `userVerification: 'required'`, attestation `none`.
4. **Sign-in Code:** 6 digits, emailed to `OWNER_EMAIL` (no email field on the page; the address is
   shown masked). Lives 10 minutes; stored hashed. At most 3 sent per 15 minutes, and every
   unexpired one works. Wrong guesses never use a code up; ten in 15 minutes pause codes.
5. **Resend**, sending from `flock@candeegenerations.com`, as a new outbound client. In a sandbox it
   sends only to `OWNER_EMAIL`; with no `RESEND_API_KEY` it logs the code (local dev).
6. **Sessions:** the 7-day JWT stays, plus a session counter (`settings` key `sessionGeneration`)
   carried in the JWT and checked in `sessionTokenValid`. "Sign out everywhere" bumps it; removing a
   Passkey bumps it.
7. **Fail closed:** outside a sandbox, start-up refuses without `OWNER_EMAIL`, `JWT_SECRET` and
   `RESEND_API_KEY`. Only a sandbox may run with no login.
8. **Staging:** the production-copy import (`server/db/incoming-import.ts`) deletes `passkeys` and
   `sign_in_codes` as it does Bots. Sign in to staging with a code, then register a staging Passkey.
9. **Settings is redesigned** to Document Settings' layout (a rail of routed sections), and gains a
   Sign-in section.

## Build

Two PRs, in this order. The first changes no behaviour, so it can ship and settle before sign-in
changes.

### PR 1 — Settings redesign (`refactor:`)

Match `src/pages/schedules-settings/schedules-settings-layout.tsx`: a heading, a left rail of
`Link`s (horizontal scroller below `lg`), and an `<Outlet />` in a local `<Suspense>`.

| Section     | Route                   | Cards                                                             |
| ----------- | ----------------------- | ----------------------------------------------------------------- |
| General     | `/settings/general`     | Appearance, AI Model                                              |
| Messaging   | `/settings/messaging`   | Prayer Request, Birthdays & Anniversaries, Send-me-a-text Webhook |
| Devotions   | `/settings/devotions`   | Devotions                                                         |
| Calendar    | `/settings/calendar`    | Church Calendars                                                  |
| Connections | `/settings/connections` | Connections (Canva, Metricool), Shepherd's Assistant              |

- `src/routes/_app/settings/route.tsx` (layout, loader `settingsQueries.all()`, keeps
  `codeSplitGroupings: []`), `index.tsx` redirects to General, one file per section. Split
  `settings-page.tsx` into `src/pages/settings/*-section.tsx`.
- `/settings?connection=…` (old bookmarks) redirects to `/settings/connections` with the same
  search; the `connection`/`connectionError` search schema moves to the Connections route.
  `appReturnUrl` (`server/lib/mcp-client/oauth.ts:42`) and its test return
  `/settings/connections?…`; `connections-card.tsx` navigates `from` the new route.
- `app-shell.tsx:85` highlights Settings on any `/settings/*` path.
- `calendar-page.tsx:239,303` link to `/settings/calendar`; check `home-page.tsx:222`'s target.
- Command palette: "Settings → General", etc., as Document Settings does (`src/lib/search/actions.ts`).
- PR screenshots (light + dark) of each section, desktop and phone.

### PR 2 — Passkeys and Sign-in Codes (`feat:`)

Load the TanStack Intent skills for Start server routes before starting (`pnpm exec intent list`).

**Schema** (`server/db/schema-auth.ts`, then `pnpm db:generate`):

- `passkeys`: `id` (credential ID, base64url, PK), `public_key` (blob), `counter`, `transports`
  (JSON), `aaguid`, `name`, `created_at`, `last_used_at`.
- `sign_in_codes`: `id`, `code_hash`, `expires_at`, `created_at`.
- Seed (`server/db/seed.ts`): one fake Passkey row named "Seed Passkey" so the Sign-in section shows
  a list on PR environments (it can't sign in; PR environments have no login).

**Server** (`server/services/sign-in.ts`, routes in `server/start/auth.ts`):

- Dependency: `@simplewebauthn/server` and `@simplewebauthn/browser`. RP ID and origin come from the
  request's host (one instance per domain); WebAuthn challenges kept in a short-lived signed cookie.
- Public server routes (no session needed):
  - `POST /api/auth/passkey/options` → authentication options (empty `allowCredentials`, so the
    authenticator offers its discoverable Passkeys).
  - `POST /api/auth/passkey/verify` → verifies, updates `counter`/`last_used_at`, sets the cookie.
  - `POST /api/auth/code/send` → emails a code (rate limited; always answers 200 with the masked
    address).
  - `POST /api/auth/code/verify {code}` → sets the cookie on a match.
  - Lockout-proof limits (all one bucket, since the client IP is hidden): sending a code never cancels
    an earlier one, and any unexpired code works; wrong guesses never use a code up, but ten in 15
    minutes refuse codes until the window passes; only failed Passkey sign-ins count toward their
    limit, so a Passkey that verifies always gets in.
  - `GET /api/auth/status` gains `ownerEmailMasked`.
- Signed-in server functions (`src/lib/server-fns/sign-in.functions.ts`): registration options and
  verify (adds a Passkey, named from the AAGUID), list, rename, remove (bumps the session counter),
  sign out everywhere.
- `sessionTokenValid` checks the JWT's `gen` against `sessionGeneration`.
- `authEnabled` becomes `!!OWNER_EMAIL && !!JWT_SECRET`; `runStartup()` (`server/startup.ts`) throws
  outside a sandbox when `OWNER_EMAIL`, `JWT_SECRET` or `RESEND_API_KEY` is missing.
- Remove `AUTH_PASSWORD_HASH`, the password route body, `bcryptjs` if unused elsewhere, and its line
  in `preview-env.ts` (delete `OWNER_EMAIL` there instead).

**Email client** (`server/lib/email.ts`): `sendEmail({to, subject, text})` through Resend's SDK.
Checks the sandbox once: in a sandbox, refuses any `to` but `OWNER_EMAIL`; with no key, logs. Add a
row to the table in `docs/conventions/outbound-calls.md`.

**UI:**

- `src/pages/login-page.tsx`: "Sign in with passkey" (with conditional mediation so iOS offers the
  Passkey in the keyboard bar), and "Email me a code instead" → a 6-digit field with
  `autocomplete="one-time-code"`.
- After a code sign-in, "Use Face ID next time on this device?" → registers a Passkey. "Not now" is
  remembered on the device (local storage) for 30 days.
- Settings → **Sign-in** (`/settings/sign-in`, second in the rail): the Passkey list (name, added,
  last used; rename, remove with a confirm that says it signs out everywhere), "Add a passkey", and
  "Sign out everywhere". Add to the command palette.

**Staging import:** `server/db/incoming-import.ts` clears `passkeys` and `sign_in_codes` alongside
`clearBots`.

**Tests** (Vitest): code expiry, the wrong-guess and send limits, earlier codes still working; sandbox email refusal for other
addresses; session-counter revocation; fail-closed start-up; the import clearing Passkeys.
WebAuthn verification itself is the library's; test our wiring with its fixtures.

**Docs:** RUNBOOK → a "Sign-in" section: the env vars, Resend domain (SPF/DKIM on
`candeegenerations.com`), how to recover (a Sign-in Code), and the cutover below. CLAUDE.md: one line under Key Patterns.

## Cutover (production)

1. In Railway (production and staging): set `OWNER_EMAIL` and `RESEND_API_KEY`. Verify the sending
   domain in Resend.
2. Merge PR 2 through the release. If a variable is missing the deploy fails and the previous
   (password) deploy keeps running.
3. Sign in with a Sign-in Code; register iCloud Keychain on the iPhone and Bitwarden on the laptop.
4. Delete `AUTH_PASSWORD_HASH` from Railway.

## Open

- Whether other pastors' instances later bring their own Resend sender (this one sends from
  `flock@candeegenerations.com`, decided 2026-12-10).
