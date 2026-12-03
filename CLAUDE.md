# CLAUDE.md

## Project Overview

Central Flock is a macOS desktop app for managing contacts and sending personalized bulk SMS via the native Messages app. Full-stack TypeScript monorepo with React frontend and Express backend using SQLite.

## Commands

- `pnpm dev` — Start the TanStack Start dev server (port 5173): pages, server functions, and the Express app for the `/api` routes not yet ported
- `pnpm build` — TanStack Start production build into `.output/` (`pnpm start` runs it)
- `pnpm lint` — Run TypeScript type checking (both `tsconfig.app.json` and `tsconfig.server.json`) + oxlint
- `pnpm test` — Offline unit tests (Vitest; DB module is stubbed)
- `pnpm test:ai` — Live Claude smoke test, one call per AI feature against a temp DB copy (costs cents; `AI_TEST_ALL=1` adds the expensive features)
- `pnpm db:generate` — Generate Drizzle migration files
- `pnpm db:migrate` — Apply pending migration files (idempotent; ledger in `__drizzle_migrations`)
- `pnpm db:push` — Diff schema and push directly (skips migration files; dev convenience, not for prod)
- `pnpm db:studio` — Open Drizzle Studio for visual DB management

## Operations

Production runs on Railway at `https://flock.cgen.cc`; a merge to `main` deploys it. Its database is `/data/central-flock.db` on the Railway volume, and it is the only live data. Test on a PR environment (fake seed data), `staging` (a copy of production) or locally with `CENTRAL_FLOCK_SANDBOX=1`. See [RUNBOOK.md](./RUNBOOK.md) for deploys, destructive migrations, rollback and backups.

## Architecture

- **Frontend:** `src/` — React 19, TanStack Start (SPA mode) and TanStack Router, TailwindCSS 4, Radix UI, TanStack React Query. Pages not yet ported still run on React Router inside the catch-all route (`src/legacy-routes.tsx`) until Phase 4 step 5
- **Backend:** `server/` — Start server functions and server routes, Express 5 (mounted in the same process until step 5), Drizzle ORM, better-sqlite3
- **Database:** SQLite, `/data/central-flock.db` on Railway (`CENTRAL_FLOCK_DB_PATH`); the repo's `./central-flock.db` is the Mac copy frozen at the 2026-11-25 switch and is only a local default. Schema in `server/db/schema.ts`
- **Path alias:** `@` maps to `./src` (configured in `vite.config.ts` and `tsconfig.app.json`)
- **macOS integration:** AppleScript in `server/services/applescript.ts` for Messages and Contacts

## Code Style

- Prettier: no semicolons, single quotes, no bracket spacing, 120 print width, 2-space indent
- Import sorting via `@trivago/prettier-plugin-sort-imports` (third-party first, then local)
- Conventional commits enforced by commitlint (`feat:`, `fix:`, `chore:`, etc.)
- Pre-commit hook runs `sort-package-json` on `package.json` via lint-staged
- TypeScript strict mode enabled for both frontend and server
- `noUnusedLocals` and `noUnusedParameters` enabled on server tsconfig

## Database

Schema is in `server/db/schema.ts` using Drizzle ORM. Tables: `people`, `groups`, `people_groups` (junction), `messages`, `message_recipients`, `drafts`, `templates`, `global_variables`. SQLite with WAL mode and foreign keys enabled (`server/db/index.ts`). After schema changes, run `pnpm db:generate` and commit the migration; Railway applies pending migrations at start-up (`pnpm start` runs `db:migrate`).

## Key Patterns

- Conventions live in `docs/conventions/` (index: `README.md`). A new default library or pattern gets a file there, a line here and a lint rule where possible.
- Outbound calls: anything that leaves the app goes through an approved client that checks sandbox mode; no raw `fetch` in `server/` (lint-enforced) — see `docs/conventions/outbound-calls.md`.
- Seed data: a new table or feature adds fake rows to `server/db/seed.ts` in the same change, 555-0100–0199 numbers only — see `docs/conventions/seed-data.md`.
- Background jobs start only from the one start-up hook, `runStartup()` in `server/startup.ts`, after the sandbox check; production stays at 1 replica — see `docs/conventions/schedulers.md`.
- Deploys: a merge to `main` deploys to Railway; PR environments are sandboxes on seed data — see `docs/conventions/deploy-and-staging.md`.
- Data loading: every TanStack Query read goes through a `queryOptions` factory in `src/lib/queries/<section>.ts` with keys from `queryKeys`; no inline query keys — see `docs/conventions/data-loading.md`.
- Server functions (Start): `createServerFn` in `src/lib/server-fns/<section>.functions.ts`, server code imported inside the handler, the `*-api.ts` function switched with `viaServerFn`; login and errors come from the global middleware in `src/start.ts`; anything called by URL from outside is a server route — see `docs/conventions/server-functions.md`.
- Routes (TanStack Router): pages are file routes under `src/routes/_app/` with Zod-validated search params and loaders that call `preloadQuery`; links into pages not yet ported use `LegacyLink`/`useLegacyNavigate` — see `docs/conventions/routes.md`.
- API client with typed helpers in `src/lib/api.ts`
- Express routes in `server/routes/` (people, groups, messages, drafts, templates, global-variables, import, contacts)
- Claude models are configured only in `server/lib/ai-models.ts`; changing it (or the SDK version) triggers `pnpm test:ai` in pre-commit — see RUNBOOK.md → Upgrading Claude models. All Claude calls go through `createMessage` in `server/lib/anthropic-client.ts`; a new AI feature should too, and should get a case in `server/test/ai-smoke.ai.test.ts`.
- Message sending is async with batch processing via `server/services/message-queue.ts`
- Template variables: `{{firstName}}`, `{{lastName}}`, `{{fullName}}`
- Phone numbers stored in E.164 format, validated as 10-digit US numbers
- CSV import via `/api/import` (preview + execute); CSV export via `/api/people/export` and `/api/groups/:id/export`
- Command palette (Cmd+K): when adding/removing/renaming a route in `src/routes/_app/` (or `src/legacy-routes.tsx`) or a nav entry in `src/lib/nav-config.ts`, keep the palette in sync. Sidebar nav actions are derived from `navGroups` in `src/lib/search/actions.ts` (so sidebar routes update automatically); non-sidebar routes need an explicit entry there. New searchable entities get a provider in `src/lib/search/providers/` (registered in `providers/index.ts`); a new group also needs `GROUP_ORDER` + `PREFIX_TO_GROUP` in `src/components/command-palette.tsx`.
- Usage frecency / Recents: route visits are logged (`route_visits` table) by the shell hook `use-route-visit-logger`; sections reorder Navigation and frecent entities feed the Recent group via `/api/usage/*`. When you add a new entity detail route (`/section/:id`), add a pretty-label entry for its section in `server/services/usage-entity-resolver.ts` — without one it still works but shows a generic "Section #id" label (a dev-only console warning flags the gap). If the entity can also appear in Recents, set `navPath` on its provider items so the Recent entry de-dupes against the provider result.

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
