# Server functions and server routes

Under TanStack Start, the app's own reads and writes are **server functions** (`createServerFn`),
and anything another system calls by URL is a **server route** (a file route with
`server.handlers`). There is no Express: [plans/tanstack-migration.md](../../plans/tanstack-migration.md)
Phase 4 moved every `/api` route to one or the other, and step 5 removed Express.

## Use

- **Server functions** in `src/lib/server-fns/<section>.functions.ts`, one export per call,
  `createServerFn({method: 'GET'})` for reads and `'POST'` for writes, with `.validator(...)` for any
  input.
- **Import server code inside the handler** (`await import('../../../server/...')`), never at the top:
  the database opens on import, and these modules also load while the build prerenders the shell.
  Put the logic in a service under `server/services/`.
- **Call it from a `src/lib/*-api.ts` function**, which the `queryOptions` factories and mutations
  use, so pages never import a server function directly.
- **Rely on the global middleware** in `src/start.ts`, which every server function runs through:
  - the login check (the session cookie's JWT; nothing when auth is off). A refusal is a 401, and
    the browser goes to `/login`;
  - errors as `/api` answered them before: a `SandboxBlockedError` keeps its message (409) and stays out of
    Sentry; anything else goes to Sentry and reaches the client as an `Error` with only the message;
    no answer at all, or a gateway error page, reads "Server unreachable".
- **Throw `HttpError`** (`server/lib/http-error.ts`) from a service for an expected failure (a 404,
  a 400, a 409): the middleware answers with its status and message and doesn't report it to Sentry.
  A plain `Error` is a reported 500.
- **Keep process-wide state in `processState()`** (`server/lib/process-state.ts`), not in a
  module-level `let` or `Map`. The Start build loads server modules twice (Nitro's copy for the
  start-up plugin's schedulers, the SSR copy for server functions and routes), so module state would
  split in two: the send queue, the Messages send lock and the OAuth sign-ins pending already use it.
- **Validators** check the shape the service relies on (`src/lib/server-fns/validate.ts`,
  `server/start/server-fn-input.ts`): an object body, a numeric id, string query values. The service
  answers a missing or bad field with its own 400.
- **Server routes** for anything called by URL rather than by the app's own code: `/webhooks/*`
  (cgen-api), login, logout and the auth status (`src/routes/api/auth.*.ts`, public), the Connections
  OAuth callback, file downloads (the CSV exports) and `/uploads/*`. Load the server half with a
  dynamic import from the handler (`server/start/*.ts`), and put the logic in a transport-free
  function where it is more than a few lines, as `server/webhooks/` does. Any other path under `/api`
  answers a JSON 404 (`src/routes/api/$.ts`).

Example, the step 3 pilot:

```ts
// src/lib/server-fns/home.functions.ts
export const getHome = createServerFn({method: 'GET'}).handler(async () => {
  const {getHomeSummary} = await import('../../../server/services/home-summary')
  return getHomeSummary()
})

// src/lib/api.ts: what the queryOptions factory calls
export function fetchHome(): Promise<HomeResponse> {
  return getHome()
}
```

Unit tests run without Start's compiler, so `vitest.config.ts` stubs every `*.functions.ts` module
(its exports reject). A frontend test that needs data mocks the `*-api.ts` function.

## Don't

- Make a public endpoint (login, the auth status, a webhook) a server function: every server function
  requires a login. Make it a server route.
- Import `server/` modules at the top of a route or `*.functions.ts` file, or read `process.env` at
  module scope there.
- Check the login, catch errors for Sentry, or redirect to `/login` inside a server function. The
  middleware does it once for all of them.
- Accept `X-API-Key` in the server-function middleware. A tool outside the app gets a server route
  behind `requireApiAccess` (`src/routes/api/-api-route.ts`: a session cookie or `X-API-Key` matching
  `API_KEY`), as `POST /api/devotions/timestamps` has for the Premiere plugin.
- Import `express`, `cors`, `cookie-parser` or `express-rate-limit` in `server/` (lint-enforced).
  Rate limits use `hitRateLimit` (`server/lib/rate-limit.ts`).
- `fetch('/api/...')` from a route loader: call the server function.

## Enforced by lint

`lint/server-fn-rules.js`, registered in `.oxlintrc.json`, fails `pnpm lint` on a static import of
`server/` from `src/` (**`central-flock-server/no-static-server-import`**), and `no-restricted-imports`
fails it on an Express import in `server/`. Type-only imports and
`await import()` are fine. Exempt: `src/lib/repeat-rules.ts` and `src/lib/fair-booth-render.ts`,
which re-export pure functions the browser and server share.

## Webhooks: what isn't byte-identical

Before Express went, `scripts/webhooks-replay.ts` sent the same requests to both and compared status,
`Content-Type`, the rate-limit headers and the exact body (66 cases, no difference). These differ, and
no caller reads them: Express's `X-Powered-By`, `ETag` (so no 304 answers) and CORS headers
(`Vary: Origin`, `Access-Control-*`, the preflight answer to `OPTIONS`). An unknown path under
`/webhooks` gets Express's 404 page, as before.
