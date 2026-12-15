# Central Flock Runbook

Operational procedures for the live Central Flock instance. Production has run on Railway at
`https://flock.cgen.cc` since 2026-11-25. Its database is `/data/central-flock.db` on the
production service's volume (`central-flock-volume`), and it is the only live data. Treat any
procedure here that touches the production environment or its volume as a real production change.

The `./central-flock.db` in the repo folder on the Mac is the old Mac copy, frozen at the switch.
Nothing live reads or writes it. The safe places to try things are a PR environment (fake seed
data), `staging` (a copy of production, loaded by hand) or a local run with
`CENTRAL_FLOCK_SANDBOX=1`. See [docs/conventions/deploy-and-staging.md](./docs/conventions/deploy-and-staging.md).

How the switch was done, and the rollback to the Mac, are in
[plans/railway-cutover.md](./plans/railway-cutover.md). Mac-only work (Messages, Contacts,
Calendar) goes through cgen-api on the Mac mini
([ADR 0043](./docs/adr/0043-railway-hosting-with-mac-work-behind-cgen-api.md)).

## PR preview environments (Railway)

Railway gives each pull request its own environment (Project Settings → Environments → PR
Environments). Its **Base Environment** is `staging`, so PRs into `staging` (every feature PR) get
one; with no base set, Railway only made them for PRs into `main`. Railway copies the base
environment's **unsealed** variables into it, so the app doesn't rely on them: any Railway
environment whose `RAILWAY_ENVIRONMENT_NAME` isn't `production` is forced into sandbox mode at start-up (`server/lib/preview-env.ts`). That means:

- its own database and uploads under `/data/preview/`, seeded with fake people (555 numbers);
  production's files are never opened, even if the volume was copied;
- no texts, Claude calls, MCP, webhooks or background jobs; no snapshots; Sentry tags errors with
  the environment's name;
- no login: it drops the `OWNER_EMAIL`/`JWT_SECRET` it copies from staging (staging keeps its
  own). It holds only fake data, but don't paste anything real into it.

A PR branch cut from `main` before this guard merged (PR 32) doesn't have it: merge or rebase
it onto `main` before it gets a preview. Railway deletes the environment when the PR is merged or
closed.

## Load real data into staging

`staging` is a sandbox like a PR environment: it runs from `/data/preview` on its own volume and
never sends anything. At boot, a sandbox imports `<volume>/preview/incoming/central-flock.db` and
`uploads.tar.gz` if they are there (`server/db/incoming-import.ts`), then moves them out of
`incoming`. **This happens every night:** the Mac's backup job (`scripts/backup-dbs-pull.sh`,
`cc.cgen.central-flock-backup`, 03:00) pulls production's snapshot into iCloud, then uploads it to
staging and redeploys it. Staging therefore starts each day on last night's data, anything entered
on staging is replaced, and Bots signed in to staging are signed out (staging's own passkeys and
sessions are kept). Staging also re-runs any
migration it has that production hasn't yet, on fresh data, so a migration that breaks on real data
fails that morning's staging deploy and the release PR's `Staging deploy` check. A failed upload or
redeploy alerts `staging_refresh_failed`; `STAGING_REFRESH=0` skips the step. The job runs the
script from the main checkout (`~/repos/cgen/central-flock`), so keep that checkout on `staging`.

To load it by hand (or another day's backup), run this from the repo root on the Mac:

```bash
D="$HOME/Library/Mobile Documents/com~apple~CloudDocs/Backups/central-flock/<newest date>"
railway volume -e staging files --volume central-flock-volume upload "$D/central-flock.db" /preview/incoming/central-flock.db --overwrite
railway volume -e staging files --volume central-flock-volume upload "$D/uploads.tar.gz" /preview/incoming/uploads.tar.gz --overwrite
railway redeploy --environment staging --service central-flock --yes
```

- **`-e staging` must come right after `railway volume`.** Put after the subcommand, it fails
  with `unexpected argument '--environment'`:
  `railway volume list --environment staging` fails, `railway volume -e staging list` works.
  Without `-e`, the CLI targets the linked environment, which may be production, and staging's
  volume has the same name as production's (`central-flock-volume`).
- **The path is `/preview/incoming`, not `/incoming`,** because staging runs from `/data/preview`.
  Paths are relative to the volume, which is mounted at `/data`.
- **Check it worked:** `railway logs --environment staging --service central-flock` shows
  `Sandbox: imported the production copy from /data/preview/incoming`. After that,
  `railway volume -e staging files --volume central-flock-volume list /preview/incoming` lists
  nothing.
- **The same steps load a PR environment.** Use its environment name (e.g. `central-flock-pr-36`)
  in place of `staging`. A PR environment has no login, though, so think twice before putting real
  data in one.

Restoring **production** from a backup is a different procedure: see
[plans/railway-cutover.md](./plans/railway-cutover.md) → "Restoring from a snapshot".

## Deploying

**A merge to `main` deploys production, and a merge to `staging` deploys staging.** Changes reach
`main` through a release (see Releasing below). Railway builds the commit with `pnpm build`, then
starts it with `pnpm start`, which runs `pnpm db:migrate` (through `migrate-guarded.ts`, which copies production first when migrations are pending), `pnpm db:seed` (a no-op on production's
data) and the server. Pending migrations therefore run on the first start of the new deploy. There
is no pre-deploy command, because Railway doesn't mount the volume for one.

`railway.json` gives every environment a health check on `/api/auth/status` (300 s to answer 200,
which covers the migrations). The route loads the sign-in code, so a deploy whose start-up failed
or whose sign-in can't load (as when `pnpm start` stopped preloading `reflect-metadata`) is marked
failed and the previous one keeps serving.

- Check a change on its PR environment before merging it into `staging`, and on `staging` (real
  data) before releasing it.
- After a release merges, watch the deploy in Railway or with
  `railway logs --environment production --service central-flock`. A healthy start shows the
  migrations applied and the schedulers starting, and **not** `Sandbox: background jobs disabled`.
- Don't deploy from the Mac. `scripts/deploy.sh` and the launchd service
  (`cc.cgen.central-flock`) belong to the retired Mac setup. The plist is parked in
  `~/Library/LaunchAgents/retired/` for the rollback in
  [plans/railway-cutover.md](./plans/railway-cutover.md) → "Rollback".

### Migrations that drop or rebuild tables

**Production copies itself before every deploy that brings new migrations.** `pnpm start` migrates
through `server/scripts/migrate-guarded.ts`: when the database hasn't run some of the deploy's
migrations, it first copies the database (not uploads; migrations don't touch them) to
`/data/backups/pre-migrate/<date-time>-<last migration>/central-flock.db`, counts every table's rows,
migrates, and counts again. `report.json` beside the copy lists the migrations, both counts and any
table that lost rows. Once the app is up it posts the result to the alerts channel: _row counts
match_ (info) or _Migrations removed rows_ (warning, with each table). A failed migrate posts
_Migrations failed on deploy_ (error) from the script itself, since that deploy never boots; Railway's
restarts of the failed start within 15 minutes reuse the same copy and don't alert again. Reports
that couldn't be sent go out at the next successful boot, oldest first. The newest 5 copies are kept;
the nightly snapshot never overwrites them. Hotfixes get the same copy.

So there is nothing to do before merging, but **read the alert after the deploy**. A drop that a
migration meant to make (deleting rows on purpose) still shows as a warning. To restore from a
pre-migration copy, follow [plans/railway-cutover.md](./plans/railway-cutover.md) → "Restoring from a
snapshot" with that copy's `central-flock.db` (keep the current uploads).

A snapshot by hand still works, for example before a risky restore:

```bash
railway ssh --environment production --service central-flock -- pnpm snapshot:now
```

It writes `/data/backups/<date>/` (the same place as the nightly snapshot, which it replaces for
that day).

Drizzle's migrator ignores `PRAGMA foreign_keys = OFF`, so dropping a parent table can cascade into
its children. Snapshot the child tables (or the whole DB, as above) and check their row counts after
the deploy.

## Releasing

Every change goes through `staging` first. Releasing is one merge; the rest is automatic:

1. **Feature PRs target `staging`** (the default branch). Squash-merging them is fine. Each gets a PR
   environment (seed data); after the merge, Railway deploys `staging`, which runs it on the copy of
   real data.
2. **Release PR** (`.github/workflows/release-pr.yaml`) opens the release PR, `staging` → `main`, on
   the first merge into `staging` after a release, and updates it on every merge after that. Its
   title and description preview the next version and `CHANGELOG.md` entry, worked out from the
   conventional commit titles since the last tag (`commit-and-tag-version`, configured in
   `.versionrc.json`): `feat` → minor, `fix` → patch, a breaking change (`feat!:`) → major.
   **Staging Deploy Status** (`.github/workflows/staging-deploy-status.yaml`) follows Railway's
   staging deploy of the PR's head commit: it sets the `Staging deploy` check, which `main`'s
   ruleset requires, and keeps one comment on the release PR saying whether staging is deploying,
   up or failed.
3. **Merge the release PR with "Create a merge commit"** when `staging` has been checked. `main`'s
   ruleset allows nothing else. That deploys production. **Release**
   (`.github/workflows/release.yaml`) then:
   - commits the version and changelog entry to `main` (a second, small deploy);
   - tags that commit `vX.Y.Z` and publishes a GitHub Release with the entry;
   - fast-forwards `staging` to `main`.

Both workflows run as the **cgen-release-bot** GitHub App (an app of the CandeeGenerations
organization, secrets `RELEASE_APP_ID` and `RELEASE_APP_PRIVATE_KEY`). Both rulesets let it bypass
the PR rule, so it can push the version commit, and its PRs get their checks like a person's would.
Only `feat`, `fix`, `perf` and `revert` commits appear in the changelog, so PR titles are the
changelog: write them for a reader.

**Hotfix:** a PR straight into `main` (merge commit) is a release too: Release bumps the patch
version, tags it and brings `staging` up to date. If `staging` has commits `main` lacks, it can't be
fast-forwarded, so Release opens a sync PR, `main` → `staging`: merge it with a merge commit, never
a squash.
A hotfix PR never gets the `Staging deploy` check (only `staging` deploys set it), so merge it
with the ruleset bypass.

**Deploy notices:** **Deploy Notify** (`.github/workflows/deploy-notify.yaml`) posts to the
Mattermost release channel after each successful Railway deploy of `staging` (the commit's title and
PR) and production ("vX.Y.Z is live" with the release notes). PR environments and redeploys of the
same commit stay quiet. It posts through a Mattermost incoming webhook on that channel, stored as the
repository secret `MATTERMOST_RELEASE_WEBHOOK_URL`; without the secret it posts nothing. To move it to
another channel, make a new incoming webhook there and replace the secret.

## Rolling back a bad deploy

1. **Code only (no schema change):** revert the commit on `main` and merge the revert (for a
   release, `git revert -m 1 <merge commit>`). Then merge `main` into `staging`, so staging has the
   revert too (Release opens that sync PR when it can't fast-forward `staging`). Railway
   deploys it like any other merge. Railway's dashboard can also roll the service back to an earlier
   deployment, which is quicker but leaves `main` out of step until the revert lands.
2. **The deploy ran a migration:** the old code may not work on the new schema, so restore the
   database as well. Follow [plans/railway-cutover.md](./plans/railway-cutover.md) → "Restoring
   from a snapshot", picking the snapshot from before the deploy (the one `snapshot:now` took, or
   the previous night's), and revert the commit on `main` in the same window.
3. **Check it worked:** `/api/people/export` returns 401 when signed out (the service is up and
   auth-gated), the web UI loads message history with the most recent rows, and the boot log shows
   the schedulers starting.

Investigate what went wrong on a copy (load it into `staging`, see above), not on production.

## Bots (the Shepherd's Assistant)

Outside AIs sign in to Central Flock's MCP server at `/mcp` (plans/central-flock-mcp.md). Grok
connects to **production only**; staging's import signs every Bot out of the copy.

- **Connect Grok:** grok.com → Connectors → New Connector → Custom, URL `https://flock.cgen.cc/mcp`.
  Grok opens Central Flock's sign-in in a popup: log in, tick the Areas it should have, Allow.
- **See or switch one off:** Settings → The Shepherd's Assistant shows each Bot, its Areas and its
  last use. Switch off stops its tokens at once; it signs in again through the consent page.
- **Lifetimes:** an access token lasts an hour; the refresh token is replaced on every use and
  lapses after 90 days unused, so an active Bot stays signed in.
- **Test a change on a PR environment** with `pnpm mcp:check https://<pr-environment>.up.railway.app`:
  it registers, clicks Allow in a headless browser, calls every tool and checks token refresh.
  Never point it, or any test client, at production.

## Sign-in

The Owner signs in with a passkey or a Sign-in Code emailed to `OWNER_EMAIL`; there is no password
([ADR 0046](docs/adr/0046-passkeys-and-sign-in-codes-replace-the-password.md)). Production and
staging need, in Railway → Variables:

| Variable         | What                                                                                |
| ---------------- | ----------------------------------------------------------------------------------- |
| `OWNER_EMAIL`    | Where codes go. Its inbox is the master key: give it two-factor sign-in.            |
| `JWT_SECRET`     | Signs sessions, challenges and code hashes. Changing it signs everyone out.         |
| `RESEND_API_KEY` | Sends the codes (resend.com → API Keys, "Sending access").                          |
| `RESEND_FROM`    | Optional. Default `Central Flock <flock@candeegenerations.com>`; a verified sender. |
| `EMAIL_REPLY_TO` | Optional. Where replies go; defaults to `OWNER_EMAIL`.                              |

- **Fails closed.** Outside a sandbox the app won't start without the first three: the process
  exits, the health check (`railway.json` → `/api/auth/status`) fails, and Railway keeps the
  previous deploy running. Add the variable and redeploy.
- **Sending domain.** In Resend → Domains, add `candeegenerations.com` (or the `RESEND_FROM`
  domain) and the SPF/DKIM records it lists, before the first code is sent.
- **Staging** emails only `OWNER_EMAIL` (sandbox rule). Production's passkeys are dropped when
  real data is loaded into staging, and staging's own passkeys and sessions are carried over from
  the database the copy replaces, so a staging passkey survives the nightly refresh. Sign in there
  with a code once and add a staging passkey.
- **Lost every device:** "Email me a code" on the login page, then add a passkey again.
- **Lost one device:** Settings → Sign-in → Remove its passkey. That signs out every other device.
- **Suspect a session was stolen:** Settings → Sign-in → Sign out everywhere (or change
  `JWT_SECRET`).

### Cutover from the password (once)

1. Set `OWNER_EMAIL` and `RESEND_API_KEY` on **staging** and **production** and verify the sending
   domain in Resend. Then merge the passkey PR into `staging`: without them staging's deploy fails.
2. On staging, sign in with a code and add a passkey; then release to production.
3. On production: sign in with a code (existing sessions end at the switch), add a passkey on the
   iPhone (iCloud Keychain) and one in Bitwarden on the laptop.
4. Delete `AUTH_PASSWORD_HASH` from Railway; nothing reads it any more.

## Upgrading Claude models

Models are configured only in `server/lib/ai-models.ts` (`AI_MODELS`). To upgrade:

1. Point the key (`sonnet` / `opus` / `haiku`) at the new model ID.
2. Add the old ID to `LEGACY_MODEL_TO_KEY` so any exact ID stored in the DB follows the upgrade.
3. Read the new model's migration guide for breaking changes and check our call sites for each: `temperature`/`top_p`/`top_k`, assistant prefill, forced `tool_choice`, disabled thinking, the default effort, and whether `max_tokens` leaves room for adaptive thinking. Revisit the `claude-haiku-4-` special cases in `effortConfig` / `webSearchTool` if a model line changes capabilities.
4. Run the full live suite once by hand, including the expensive features. Production's key is
   sealed in Railway and can't be read back, so export an Anthropic API key in your shell first:
   ```bash
   export ANTHROPIC_API_KEY=<your key>
   AI_TEST_ALL=1 pnpm test:ai
   ```
   `AI_TEST_MODEL=opus` (etc.) runs the settings-driven features on a model other than the configured `defaultAiModel`.
5. Commit. The pre-commit hook re-runs `pnpm test && pnpm test:ai` (default features) whenever `ai-models.ts` or the `@anthropic-ai/sdk` version is staged, and blocks the commit on failure, so a broken model change never reaches `main` (and so never deploys). It needs `ANTHROPIC_API_KEY` in the environment: its fallback reads the retired Mac plist, which is no longer at that path. `SKIP_AI_TESTS=1` bypasses.

The live suite runs against a temp copy of the repo's `./central-flock.db` (via `CENTRAL_FLOCK_DB_PATH`), the Mac copy frozen at the switch, never production. The OCR test needs `server/test/fixtures/devotion-sheet.jpg` and is skipped without it.

## Backups

- **On Railway:** a nightly snapshot at 03:00 New York time to `/data/backups/<date>/`
  (`central-flock.db` + `uploads.tar.gz`), newest 7 kept. `railway ssh -- ls /data/backups` lists
  them, and `railway ssh -- pnpm snapshot:now` takes one on demand.
- **On the Mac:** `scripts/backup-dbs-pull.sh` (launchd `cc.cgen.central-flock-backup`, 03:00)
  downloads that night's snapshot into
  `~/Library/Mobile Documents/com~apple~CloudDocs/Backups/central-flock/<date>/`, newest 5 kept.
  Its log is `~/Library/Logs/central-flock-backup.log`, and it alerts n8n when the snapshot is
  stale, missing or broken.

To restore production from either, see [plans/railway-cutover.md](./plans/railway-cutover.md) →
"Restoring from a snapshot". The `backups/` folder in the repo on the Mac holds only Mac-era copies
(the pre-migrate snapshots from `deploy.sh` and `central-flock.db.pre-railway-cutover`).
