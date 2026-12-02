# Schedulers and the one-replica rule

Central Flock runs its background work inside the web server process: the scheduled-message
scheduler and send queue, birthday texts, fair booth reminders, calendar sync, specials, music scan
cleanup, the nightly snapshot, and boot-time recovery (Events Story runs, ungenerated sermons).

## Use

- **Start a new job from the one start-up hook**, `runStartup()` in `server/startup.ts`: boot
  tasks in `runBootTasks()`, jobs in `startBackgroundJobs()`, which a sandbox skips. Nothing else
  starts timers. The hook is called once per process, by the Express entry (`server/index.ts`)
  and by the Nitro plugin under TanStack Start (`server/start/startup-plugin.ts`), and a guard
  on `globalThis` makes a second call a no-op, so dev hot reload can't start a second copy.
- **Do the work through the approved clients** ([outbound-calls.md](./outbound-calls.md)), so a
  job that slips past the sandbox check still can't reach anything.
- **Make each job safe to restart.** Railway restarts the process on every deploy. A job must not
  double-send after a restart (record what it sent before or as it sends) and must pick up work it
  missed, or mark it failed so it can be retried, as `recoverInterruptedRuns()` does.
- **Times are local:** `TZ=America/New_York` is set on Railway.

Example:

```ts
// server/startup.ts
export function runStartup(): StartupResult {
  if (g[STARTED]) return 'already-started'
  g[STARTED] = true
  runBootTasks()
  if (isSandbox()) {
    console.log('Sandbox: background jobs disabled')
    return 'sandbox'
  }
  startBackgroundJobs()
  return 'started'
}
```

## One replica only

Every replica would run every scheduler, so two replicas would send every scheduled text twice.
**Keep the Railway service at 1 replica**, in every environment. Scaling up means moving the jobs
out first, and a Railway volume mounts on one service only, so that is a design change, not a
setting.

## Don't

- Start a `setInterval`, `setTimeout` loop or cron from a route, a module's top level, or a request
  handler.
- Run a job in a sandbox. Put new jobs in `startBackgroundJobs()`, which a sandbox never reaches.
- Do anything at build time. `vite build` boots the Start server to prerender the shell; the
  plugin skips the hook when `CENTRAL_FLOCK_BUILDING=1` (set by `pnpm build:start`).
- Raise the replica count, or add a second service that opens the same database.
