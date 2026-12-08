import {serverFnFetch} from '@/lib/server-fn'
import {createMiddleware, createStart} from '@tanstack/react-start'

// TanStack Start's global middleware (docs/conventions/server-functions.md). Every server function
// runs through both, in this order, so none can forget them:
//
// 1. serverFnErrors: on the client, every call uses serverFnFetch (unreachable server → "Server
//    unreachable", 401 → /login); on the server, a thrown error reaches the client as /api's did
//    (a sandbox refusal keeps its message and skips Sentry; anything else is reported).
// 2. requireLogin: the session cookie's JWT, as Express's requireAuth checked it for /api.
//
// Public endpoints (login, the auth status, webhooks) are server routes, never server functions.
// Server code is imported inside .server(), which the client build drops.

const serverFnErrors = createMiddleware({type: 'function'})
  .client(({next}) => next({fetch: serverFnFetch}))
  .server(async ({next}) => {
    try {
      return await next()
    } catch (error) {
      const {toClientError} = await import('../server/start/server-fn')
      throw toClientError(error)
    }
  })

const requireLogin = createMiddleware({type: 'function'}).server(async ({next}) => {
  const {assertLoggedIn} = await import('../server/start/server-fn')
  assertLoggedIn()
  return next()
})

export const startInstance = createStart(() => ({
  functionMiddleware: [serverFnErrors, requireLogin],
}))
