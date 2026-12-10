# Deploy and staging

Production runs on Railway at `https://flock.cgen.cc` since 2026-11-25. Mac-only work goes through
cgen-api on the Mac mini. See [ADR 0043](../adr/0043-railway-hosting-with-mac-work-behind-cgen-api.md)
and [plans/railway-cutover.md](../../plans/railway-cutover.md).

## How code reaches production

- **PRs target `staging`; a release carries `staging` to `main`.** A merge to `staging` deploys
  staging (real data, sandboxed) and opens or updates the release PR (`staging` → `main`). Merging
  that with a merge commit deploys production, and cgen-release-bot commits the version and
  `CHANGELOG.md` entry, tags it and brings `staging` up to date. The release PR can't merge until
  staging has deployed its head commit (the required `Staging deploy` check, also posted as a
  comment on the PR). See RUNBOOK.md → Releasing.
- **A merge to `main` deploys.** Railway builds with `pnpm build`, then starts with `pnpm start`,
  which runs `db:migrate` (copying production first when migrations are pending; RUNBOOK → "Migrations that drop or rebuild tables"), `db:seed` (a no-op in production) and the server. There is no
  pre-deploy command: Railway doesn't mount the volume for one.
- **Migrations run at every start**, so a merged migration runs on the next deploy. One that drops
  or rebuilds a table needs a manual backup first (`railway ssh -- pnpm snapshot:now`); see
  RUNBOOK.md.
- **Backups:** a nightly snapshot to `/data/backups` (7 nights) and a nightly pull to iCloud
  Drive on the Mac. Restoring: [railway-cutover.md](../../plans/railway-cutover.md) → "Restoring
  from a snapshot".
- **Rollback** of a bad deploy is reverting the commit on `main`. If the change touched the schema,
  restore a snapshot as well.

## Test copies

| Environment    | Data                                      | Status                                    |
| -------------- | ----------------------------------------- | ----------------------------------------- |
| PR environment | Fake seed data, under `/data/preview`     | On: one per PR, deleted on merge or close |
| `staging`      | A copy of production, loaded by hand      | Deploys the `staging` branch; see RUNBOOK |
| Local          | Your own file via `CENTRAL_FLOCK_DB_PATH` | Any time, with `CENTRAL_FLOCK_SANDBOX=1`  |

Any Railway environment that isn't `production` is forced into sandbox mode at start-up
(`server/lib/preview-env.ts`), whatever its variables say. Secrets that reach outside
(`CGEN_API_KEY`, `ANTHROPIC_API_KEY`, `CENTRAL_FLOCK_INTERNAL_SECRET`, login) are **sealed** in
production, so Railway never copies them into another environment.

`staging` is meant to be login-protected, because it will hold real data, and to always run in
sandbox mode.
It sets `IS_STAGING=true`, which the build turns into a red "STAGING" bar across the top of every
page (only in the environment named `staging`).

**PR environments are based on `staging`** (Railway → Project Settings → Environments → Base
Environment), so PRs into `staging` get one, and each copies staging's unsealed variables. A PR
environment still runs as a sandbox on its own seed data, with no login, whatever it copies
(`server/lib/preview-env.ts`). PR environments get a blue "PREVIEW" bar with their branch, and the local dev server a green
"DEVELOPMENT" one (`src/components/env-bar.tsx`), so no copy can be mistaken for production.

## Use

- Check a change on its PR environment before merging it into `staging`, and on `staging` before
  releasing it.
- Write PR titles for the changelog: `feat`, `fix`, `perf` and `revert` titles become its entries.
- Keep the production service at 1 replica ([schedulers.md](./schedulers.md)).
- Seal any new variable that grants access outside the app.

## Don't

- Squash a sync PR (`main` → `staging`): merge it with a merge commit. (`main`'s ruleset already
  refuses a squashed release PR.)
- Deploy from the Mac. `scripts/deploy.sh` and the post-commit hook belong to the retired Mac
  service.
- Point a test copy at production data, cgen-api or a real webhook.
- Add a pre-deploy command that touches `/data`.
