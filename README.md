# Central Flock

A macOS desktop application for managing contacts and sending personalized bulk SMS messages through the native Messages app.

## Features

- **Contact Management** — Add, edit, search, and filter contacts with phone number validation and active/inactive status tracking
- **Group Organization** — Create groups, manage memberships, and target messages to specific audiences
- **Templated Messaging** — Compose messages with `{{firstName}}`, `{{lastName}}`, and `{{fullName}}` placeholders that personalize per recipient
- **Batch Sending** — Configurable batch size and delay between batches to control send rate, with real-time progress tracking and cancellation
- **Draft System** — Save, edit, and duplicate message drafts
- **Message History** — Track delivery status per recipient with error reporting
- **CSV Import** — Bulk import contacts with duplicate detection, group auto-creation, and preview before executing
- **macOS Integration** — Send SMS via AppleScript through the Messages app and create contacts in the Contacts app
- **Dark Mode** — Toggle between light and dark themes

## Tech Stack

| Layer    | Technology                                                    |
| -------- | ------------------------------------------------------------- |
| Frontend | React 19, TypeScript, TanStack Start / Router, TailwindCSS    |
| Backend  | TanStack Start server functions and server routes, TypeScript |
| Database | SQLite (better-sqlite3) with Drizzle ORM                      |
| UI       | Radix UI, Lucide icons, Sonner toasts                         |
| Tooling  | Vite 7, pnpm, oxlint, Prettier, Husky                         |

## Prerequisites

- **macOS** (required for AppleScript SMS integration)
- **Node.js** v25+
- **pnpm** v10+

## Getting Started

```bash
# Install dependencies
pnpm install

# Push the database schema
pnpm db:migrate

# Start the dev server
pnpm dev
```

The app will be available at [http://localhost:5173](http://localhost:5173). One TanStack Start dev server serves the pages, the server functions and the server routes.

## Scripts

| Command            | Description                                  |
| ------------------ | -------------------------------------------- |
| `pnpm dev`         | Start the TanStack Start dev server          |
| `pnpm build`       | TanStack Start production build (`.output/`) |
| `pnpm start`       | Migrate, seed (sandbox only) and serve it    |
| `pnpm lint`        | Run oxlint and TypeScript type checking      |
| `pnpm db:generate` | Generate Drizzle migration files             |
| `pnpm db:migrate`  | Push schema changes to the database          |
| `pnpm db:studio`   | Open Drizzle Studio for visual DB management |

### Raycast Integration

Scripts in `scripts/raycast/` provide quick start, stop, and toggle commands for use with [Raycast](https://www.raycast.com/). The main `scripts/central-flock.sh` script supports:

```bash
./scripts/central-flock.sh start   # Start the dev server and open in browser
./scripts/central-flock.sh stop    # Stop all related processes
./scripts/central-flock.sh status  # Check if running
./scripts/central-flock.sh toggle  # Toggle start/stop
```

## Project Structure

```
├── server/
│   ├── db/
│   │   ├── schema.ts          # Drizzle database schema
│   │   ├── index.ts           # Database connection
│   │   └── migrations/        # Generated migrations
│   ├── services/              # One module per section, called by server functions and routes
│   │   ├── applescript.ts     # macOS Messages & Contacts integration
│   │   ├── csv-parser.ts      # CSV import parsing
│   │   └── message-queue.ts   # Async batch send job tracking
│   ├── start/                 # Server halves of the Start server routes and middleware
│   ├── webhooks/              # /webhooks handlers (cgen-api)
│   └── startup.ts             # The one start-up hook (schedulers, boot tasks)
├── src/
│   ├── components/            # Reusable UI components
│   ├── hooks/                 # Custom React hooks
│   ├── lib/
│   │   ├── api.ts             # Client functions and types (call the server functions)
│   │   ├── server-fns/        # TanStack Start server functions, one file per section
│   │   └── utils.ts           # Shared utilities
│   ├── pages/                 # Page components
│   ├── routes/                # File routes: _app/ holds the pages; api/, webhooks/, uploads/ are server routes
│   └── router.tsx             # The router and its QueryClient
├── scripts/                   # Shell scripts for start/stop
├── drizzle.config.ts          # Drizzle ORM configuration
└── vite.config.ts             # TanStack Start, Nitro and Vite configuration
```

## Authentication

There is one Owner per instance, who signs in with a **passkey** (Face ID, Touch ID or a password
manager such as Bitwarden) or with a **Sign-in Code** emailed to them. There is no password
([ADR 0046](docs/adr/0046-passkeys-and-sign-in-codes-replace-the-password.md)).

```
OWNER_EMAIL=you@example.com         # where Sign-in Codes go
JWT_SECRET=a-random-secret-string-at-least-32-chars
RESEND_API_KEY=re_...               # sends the codes
RESEND_FROM="Central Flock <flock@candeegenerations.com>"   # optional; must be a verified Resend sender
EMAIL_REPLY_TO=office@example.org   # optional; where replies go, defaults to OWNER_EMAIL
JWT_EXPIRY=7d                       # optional, defaults to 7d
```

Outside a sandbox the server refuses to start without the first three. Locally (`pnpm dev`) the
login is off until `OWNER_EMAIL` and `JWT_SECRET` are set; with no `RESEND_API_KEY` the code is
printed to the server log. Add passkeys in Settings → Sign-in. See RUNBOOK.md → Sign-in.

## Deployment

Central Flock runs as a macOS launchd service with an optional Cloudflare Tunnel for remote access.

### launchd Services

| Service           | Plist                                                | Logs                               |
| ----------------- | ---------------------------------------------------- | ---------------------------------- |
| Central Flock     | `~/Library/LaunchAgents/cc.cgen.central-flock.plist` | `~/Library/Logs/central-flock.log` |
| Cloudflare Tunnel | `~/Library/LaunchAgents/cc.cgen.cloudflared.plist`   | `~/Library/Logs/cloudflared.log`   |

Both services have `RunAtLoad` and `KeepAlive` enabled (start on login, auto-restart on crash).

### Environment Variables

Environment variables are set directly in the launchd plist (no `.env` file). To add or update a variable:

1. Edit `~/Library/LaunchAgents/cc.cgen.central-flock.plist`
2. Add entries inside the `<key>EnvironmentVariables</key>` dict:
   ```xml
   <key>OWNER_EMAIL</key>
   <string>you@example.com</string>
   ```
3. Restart the service (see below)

### Restarting Services

```bash
# Restart Central Flock
launchctl unload ~/Library/LaunchAgents/cc.cgen.central-flock.plist && \
launchctl load ~/Library/LaunchAgents/cc.cgen.central-flock.plist

# Restart Cloudflare Tunnel
launchctl unload ~/Library/LaunchAgents/cc.cgen.cloudflared.plist && \
launchctl load ~/Library/LaunchAgents/cc.cgen.cloudflared.plist

# Check service status (columns: PID, last exit code, label)
launchctl list | grep cc.cgen

# View logs
tail -f ~/Library/Logs/central-flock.log
tail -f ~/Library/Logs/cloudflared.log
```

## Monitoring (Sentry)

Sentry instruments both the server and the React frontend for error tracking, performance traces, and cron monitors on the four background schedulers. PII handling and rationale are in [`docs/adr/0002-sentry-pii-policy.md`](docs/adr/0002-sentry-pii-policy.md); the full implementation plan is in [`plans/sentry-integration.md`](plans/sentry-integration.md).

### Required env vars

| Variable             | Where         | Purpose                                                 |
| -------------------- | ------------- | ------------------------------------------------------- |
| `SENTRY_DSN_SERVER`  | launchd plist | Server SDK DSN. Sentry is inert when unset.             |
| `VITE_SENTRY_DSN`    | build env     | Frontend SDK DSN — baked into the bundle at build time. |
| `SENTRY_ENVIRONMENT` | launchd plist | `production` / `staging`. Defaults to `development`.    |
| `SENTRY_RELEASE`     | build env     | Git SHA tagged on each release. See build below.        |

### Source map upload (frontend)

Set these in your shell before running `pnpm build` and source maps will upload to Sentry automatically. Skip them and `pnpm build` still works — it just won't upload maps.

```
SENTRY_AUTH_TOKEN=...   # Sentry CLI token with project:releases scope
SENTRY_ORG=...
SENTRY_PROJECT_WEB=central-flock-web   # optional, defaults to this
```

### Deploying

`scripts/deploy.sh` does the full lint → build → plist update → service restart sequence with the current git SHA tagged as the release:

```bash
./scripts/deploy.sh
```

Source maps upload during build when `SENTRY_AUTH_TOKEN` + `SENTRY_ORG` are present in your shell. Without them, the build still runs — source maps just don't ship.

For a manual build without the deploy wrapper:

```bash
SENTRY_RELEASE=$(git rev-parse --short HEAD) \
VITE_SENTRY_RELEASE=$(git rev-parse --short HEAD) \
pnpm build
```

## CSV Import Format

The import feature expects CSV files with the following columns:

| Column       | Required | Description                              |
| ------------ | -------- | ---------------------------------------- |
| Phone Number | Yes      | 10-digit US phone number                 |
| First Name   | No       | Contact's first name                     |
| Last Name    | No       | Contact's last name                      |
| Groups       | No       | Comma-separated group names              |
| Status       | No       | `active` or `inactive` (default: active) |
