# Server functions and server routes

Under TanStack Start, the app's own reads and writes are **server functions** (`createServerFn`),
and anything another system calls by URL is a **server route** (a file route with
`server.handlers`). Part of [plans/tanstack-migration.md](../../plans/tanstack-migration.md) Phase 4
step 3; `/api` moves over one section per PR, and Express goes in step 5.

## Use

- **Server functions** in `src/lib/server-fns/<section>.functions.ts`, one export per call,
  `createServerFn({method: 'GET'})` for reads and `'POST'` for writes, with `.validator(...)` for any
  input.
- **Import server code inside the handler** (`await import('../../../server/...')`), never at the top:
  the database opens on import, and these modules also load while the build prerenders the shell.
  Put the logic in a service under `server/` that the Express route calls too while both exist.
- **Keep the `src/lib/*-api.ts` function** with the same name, signature and return type, and switch
  it with `viaServerFn` (`src/lib/server-fn.ts`), so the `queryOptions` factories and callers don't
  change. TypeScript then checks the server function's return type against the client type.
- **Rely on the global middleware** in `src/start.ts`, which every server function runs through:
  - the login check (the session cookie's JWT, as `requireAuth` does; nothing when auth is off). A
    refusal is a 401, and the browser goes to `/login`, as `request()` does;
  - errors as `/api` answered them: a `SandboxBlockedError` keeps its message (409) and stays out of
    Sentry; anything else goes to Sentry and reaches the client as an `Error` with only the message;
    no answer at all, or a gateway error page, reads "Server unreachable".
- **Throw `HttpError`** (`server/lib/http-error.ts`) from a service for an expected failure (a 404,
  a 400, a 409): Express answers with its status and `{error}`, the middleware with its status and
  message, and neither reports it to Sentry. A plain `Error` is a reported 500.
- **Keep process-wide state in `processState()`** (`server/lib/process-state.ts`), not in a
  module-level `let` or `Map`. The Start build loads server modules twice (Nitro's copy for the
  Express bridge and the schedulers, the SSR copy for server functions), so module state would
  split in two: the send queue, the Messages send lock and the OAuth sign-ins pending already use it.
- **Validators** check only what the Express route relied on (`server/start/server-fn-input.ts`):
  an object body, `Number(id)` as `Number(req.params.id)` read it, string query values. What Express
  let through reaches the service, which answers it as before.
- **Server routes** for anything called by URL from outside the app: `/webhooks/*` (cgen-api), the
  Connections OAuth callbacks, file downloads (the CSV exports) and `/uploads/*`. Put the logic in a
  transport-free function (input → `{status, body}`) as `server/webhooks/` does. A server route under
  `/api` (the CSV exports in `src/routes/api/`) also needs its path in `startApiPaths` in
  `vite.start.config.ts`; otherwise Nitro sends it to Express with the rest of `/api/**`.

Example, the step 3 pilot:

```ts
// src/lib/server-fns/home.functions.ts
export const getHome = createServerFn({method: 'GET'}).handler(async () => {
  const {getHomeSummary} = await import('../../../server/services/home-summary')
  return getHomeSummary()
})

// src/lib/api.ts: same name and return type as before
export function fetchHome(): Promise<HomeResponse> {
  return viaServerFn(
    () => getHome(),
    () => request<HomeResponse>('/home'),
  )
}
```

While the legacy Vite build exists, `viaServerFn` sends it to the Express route (the second
argument), and `vite.config.ts` stubs every `*.functions.ts` module so no server code reaches its
bundle. When a section's Express router is removed, the second argument goes too: call the server
function directly.

## Don't

- Make a public endpoint (login, the auth status, a webhook) a server function: every server function
  requires a login. Make it a server route.
- Import `server/` modules at the top of a route or `*.functions.ts` file, or read `process.env` at
  module scope there.
- Check the login, catch errors for Sentry, or redirect to `/login` inside a server function. The
  middleware does it once for all of them.
- Bring back the `x-api-key` bypass from `requireAuth`. Nothing calls it, and it goes with Express.
- `fetch('/api/...')` from a route loader: call the server function.

## Enforced by lint

`lint/server-fn-rules.js`, registered in `.oxlintrc.json`, fails `pnpm lint` on a static import of
`server/` from `src/` (**`central-flock-server/no-static-server-import`**). Type-only imports and
`await import()` are fine. Exempt: `src/lib/repeat-rules.ts` and `src/lib/fair-booth-render.ts`,
which re-export pure functions the browser and server share.

## Webhooks: what isn't byte-identical

`scripts/webhooks-replay.ts` sends the same requests to the Express app and the Start build and
compares status, `Content-Type`, the rate-limit headers and the exact body. These differ, and no caller
reads them: Express's `X-Powered-By`, `ETag` (so no 304 answers) and CORS headers (`Vary: Origin`,
`Access-Control-*`, the preflight answer to `OPTIONS`). An unknown path under `/webhooks` gets Express's
404 page, as the Start bridge served it; the legacy entry answered with the app's `index.html` instead.
