# CLAUDE.md

## Project Overview

Central Flock is a macOS desktop app for managing contacts and sending personalized bulk SMS via the native Messages app. Full-stack TypeScript monorepo with React frontend on TanStack Start (server functions and server routes) using SQLite.

## Commands

- `pnpm dev` — Start the TanStack Start dev server (port 5173): pages, server functions and server routes in one process
- `pnpm build` — TanStack Start production build into `.output/` (`pnpm start` runs it)
- `pnpm lint` — Run TypeScript type checking (both `tsconfig.app.json` and `tsconfig.server.json`) + oxlint + the modern-web-guidance legacy scan
- `pnpm test` — Offline unit tests (Vitest; DB module is stubbed)
- `pnpm test:ai` — Live Claude smoke test, one call per AI feature against a temp DB copy (costs cents; `AI_TEST_ALL=1` adds the expensive features)
- `pnpm mcp:check [url]` — Sign in to the MCP server as a Bot and call every tool (local dev server, or a PR environment's URL; never production)
- `pnpm release` — Bump the version and write the `CHANGELOG.md` entry (the Release workflow runs it after each merge to `main`; see RUNBOOK.md → Releasing)
- `pnpm db:generate` — Generate Drizzle migration files
- `pnpm db:migrate` — Apply pending migration files (idempotent; ledger in `__drizzle_migrations`)
- `pnpm db:push` — Diff schema and push directly (skips migration files; dev convenience, not for prod)
- `pnpm db:studio` — Open Drizzle Studio for visual DB management

## Operations

Production runs on Railway at `https://flock.cgen.cc`; a merge to `main` deploys it. PRs target `staging` (the default branch, which deploys the staging environment); every merge there updates the release PR (`staging` → `main`), and merging that releases: cgen-release-bot commits the version and `CHANGELOG.md` entry, tags it and syncs `staging`. PR titles become the changelog. Its database is `/data/central-flock.db` on the Railway volume, and it is the only live data. Test on a PR environment (fake seed data), `staging` (a copy of production) or locally with `CENTRAL_FLOCK_SANDBOX=1`. See [RUNBOOK.md](./RUNBOOK.md) for deploys, destructive migrations, rollback and backups.

## Architecture

- **Frontend:** `src/` — React 19, TanStack Start (SPA mode) and TanStack Router, TailwindCSS 4, Radix UI, TanStack React Query. React Router is gone (lint bans `react-router-dom`)
- **Backend:** `server/` — TanStack Start server functions and server routes (no Express; lint bans it), services in `server/services/`, Drizzle ORM, better-sqlite3
- **Database:** SQLite, `/data/central-flock.db` on Railway (`CENTRAL_FLOCK_DB_PATH`); the repo's `./central-flock.db` is the Mac copy frozen at the 2026-11-25 switch and is only a local default. Schema in `server/db/schema.ts`
- **Path alias:** `@` maps to `./src` (configured in `vite.config.ts`, `vitest.config.ts` and `tsconfig.app.json`)
- **macOS integration:** AppleScript in `server/services/applescript.ts` for Messages and Contacts

## Code Style

- Prettier: no semicolons, single quotes, no bracket spacing, 120 print width, 2-space indent
- Import sorting via `@trivago/prettier-plugin-sort-imports` (third-party first, then local)
- Conventional commits enforced by commitlint (`feat:`, `fix:`, `chore:`, etc.)
- Pre-commit hook runs `sort-package-json` on `package.json` via lint-staged
- TypeScript strict mode enabled for both frontend and server
- `noUnusedLocals` and `noUnusedParameters` enabled on server tsconfig

## Database

Schema is in `server/db/schema.ts` using Drizzle ORM. Tables: `people`, `groups`, `people_groups` (junction), `messages`, `message_recipients`, `drafts`, `templates`, `global_variables`. SQLite with WAL mode and foreign keys enabled (`server/db/index.ts`). After schema changes, run `pnpm db:generate` and commit the migration; Railway applies pending migrations at start-up (`pnpm start` runs `db:migrate` through `server/scripts/migrate-guarded.ts`, which copies the database first).

## Key Patterns

- Conventions live in `docs/conventions/` (index: `README.md`). A new default library or pattern gets a file there, a line here and a lint rule where possible.
- Outbound calls: anything that leaves the app goes through an approved client that checks sandbox mode; no raw `fetch` in `server/` (lint-enforced) — see `docs/conventions/outbound-calls.md`.
- Seed data: a new table or feature adds fake rows to `server/db/seed.ts` in the same change, 555-0100–0199 numbers only — see `docs/conventions/seed-data.md`.
- Background jobs start only from the one start-up hook, `runStartup()` in `server/startup.ts`, after the sandbox check; production stays at 1 replica — see `docs/conventions/schedulers.md`.
- PR screenshots: a PR with a visible change embeds light and dark screenshots (seed data, `deviceScaleFactor: 2`) hosted in a `<PR number>/` folder on the `pr-screenshots` branch — see `docs/conventions/pr-screenshots.md`.
- Deploys: PRs merge into `staging`; the release PR (`staging` → `main`, merge commit) deploys to Railway; PR environments are sandboxes on seed data — see `docs/conventions/deploy-and-staging.md`.
- Data loading: every TanStack Query read goes through a `queryOptions` factory in `src/lib/queries/<section>.ts` with keys from `queryKeys`; no inline query keys — see `docs/conventions/data-loading.md`.
- Server functions (Start): `createServerFn` in `src/lib/server-fns/<section>.functions.ts`, server code imported inside the handler, called from the section's `src/lib/*-api.ts` function; login and errors come from the global middleware in `src/start.ts`; anything called by URL from outside is a server route — see `docs/conventions/server-functions.md`.
- Routes (TanStack Router): pages are file routes under `src/routes/_app/`, each naming itself with `staticData.pageName` for the top bar, with Zod-validated search params and loaders that call `preloadQuery`; links use TanStack Router's typed `Link`/`navigate` — see `docs/conventions/routes.md`.
- Confirmations: a destructive or overwriting action is a `ConfirmButton` / `ConfirmMenuItem` (press twice; `warning` shows a toast while armed); a `ConfirmDialog` only for a review or a surprise, its import lint-disabled with the reason — see `docs/conventions/confirmations.md`.
- Keyboard shortcuts: `useHotkey` from `@tanstack/react-hotkeys` in the component that owns the action; no `keydown` listeners on `window`/`document` (lint-enforced) — see `docs/conventions/hotkeys.md`.
- Devtools: the TanStack Devtools panel (`src/components/dev-tools.tsx`) loads in `pnpm dev` only — see `docs/conventions/devtools.md`.
- Debouncing: `useDebouncedValue` / `Debouncer` from `@tanstack/react-pacer`, no hand-written debounce timers; saves go through `useAutosave` — see `docs/conventions/pacer.md`.
- Tables: a list page's table is `DataTable` (`src/components/ui/data-table.tsx`, TanStack Table) with columns from `dataTableColumns` and paging from `useTablePaging` (size picker, remembered page); no raw `@/components/ui/table` in pages (lint-enforced) — see `docs/conventions/tables.md`.
- Forms: `useAppForm` (`src/components/form/app-form.ts`, TanStack Form) with a Zod schema in `validators`; unsaved, autosave and Unsent Message through `useFormUnsavedChanges` / `useFormAutosave` / `useFormUnsentMessage`; no per-field `useState` inside a `<form>` (lint-enforced) — see `docs/conventions/forms.md`.
- Shared UI: pages use the components in `src/components/ui/` (`PageHeader`, `Button`, `Tabs`, `ConfirmButton`, `Spinner`, `DataTable`, `RadioGroup`…), not hand-styled HTML; `confirm()`, spinner `Loader2` imports, raw `<table>`, native date and time inputs, hand-wired `type="file"` inputs (use `FilePickerButton` / `useFilePicker`) and underlined raw `<button>`s (use `Button variant="link"`) are lint-banned — see `docs/conventions/ui-components.md`.
- Modern web platform: `pnpm lint` runs `pnpm legacy-scan` (modern-web-guidance, pinned) and fails on any finding; Enter-to-submit uses `isEnterKey` from `src/lib/keyboard.ts`, copies sort with `toSorted` — see `docs/conventions/modern-web.md`.
- Client collections: list pages that load a whole table and edit rows in place (People, Groups, Pins, RSVP entries) read TanStack DB collections from `src/lib/collections/index.ts` with `useLiveQuery` and edit them optimistically; server-paged lists, detail pages and forms keep `queryOptions` — see `docs/conventions/db-collections.md`.
- API client with typed helpers in `src/lib/api.ts`
- Server logic lives in `server/services/` (one module per section), called by the server functions and server routes
- Claude models are configured only in `server/lib/ai-models.ts`; changing it (or the SDK version) triggers `pnpm test:ai` in pre-commit — see RUNBOOK.md → Upgrading Claude models. All Claude calls go through `createMessage` in `server/lib/anthropic-client.ts`; a new AI feature should too, and should get a case in `server/test/ai-smoke.ai.test.ts`.
- MCP server (Bots, shown as "the Shepherd's Assistant"): `/mcp` (`server/mcp/server.ts`) with Central Flock as its own OAuth server (`server/services/bots.ts`, consent page `src/routes/oauth.authorize.tsx`). Every tool names one Area from `server/lib/bot-areas.ts` and is offered only to tokens approved for it; reading and changing are separate Areas; no tool sends texts or messages — see `plans/central-flock-mcp.md`.
- Sign-in: one Owner per instance, a passkey or an emailed Sign-in Code, no password; fails closed outside a sandbox without `OWNER_EMAIL`, `JWT_SECRET`, `RESEND_API_KEY`. Email goes only through `sendEmail` in `server/lib/email.ts` — see ADR 0046 and RUNBOOK.md → Sign-in.
- Message sending is async with batch processing via `server/services/message-queue.ts`
- Template variables: `{{firstName}}`, `{{lastName}}`, `{{fullName}}`
- Phone numbers stored in E.164 format, validated as 10-digit US numbers
- CSV import via the import server functions (preview + execute); CSV export via the `/api/people/export` and `/api/groups/:id/export` server routes
- Command palette (Cmd+K): when adding/removing/renaming a route in `src/routes/_app/` or a nav entry in `src/lib/nav-config.ts`, keep the palette in sync. Sidebar nav actions are derived from `navGroups` in `src/lib/search/actions.ts` (so sidebar routes update automatically); non-sidebar routes need an explicit entry there. New searchable entities get a provider in `src/lib/search/providers/` (registered in `providers/index.ts`); a new group also needs `GROUP_ORDER` + `PREFIX_TO_GROUP` in `src/components/command-palette.tsx`.
- Usage frecency / Recents: route visits are logged (`route_visits` table) by the shell hook `use-route-visit-logger`; sections reorder Navigation and frecent entities feed the Recent group via the usage server functions (`src/lib/server-fns/usage.functions.ts`). When you add a new entity detail route (`/section/:id`), add a pretty-label entry for its section in `server/services/usage-entity-resolver.ts` — without one it still works but shows a generic "Section #id" label (a dev-only console warning flags the gap). If the entity can also appear in Recents, set `navPath` on its provider items so the Recent entry de-dupes against the provider result.

<!-- intent-skills:start -->
## Skill Loading

TanStack packages ship agent skills through TanStack Intent (`@tanstack/intent`, sources allowed in `package.json` → `intent.skills`).
Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:
- Run `pnpm exec intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm exec intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->
