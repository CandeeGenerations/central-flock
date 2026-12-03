import * as Sentry from '@sentry/node'
import {Router} from 'express'

import {appReturnUrl, finishSignIn, takePending} from '../lib/mcp-client/oauth.js'
import {type ProviderId, isProviderId} from '../lib/mcp-client/providers.js'
import {asyncHandler} from '../lib/route-helpers.js'
import {checkConnection, disconnectConnection, listConnections, startConnection} from '../services/connections.js'

export const connectionsRouter = Router()

// The authenticated endpoints' logic lives in server/services/connections.ts, which the Connections
// server functions call too.
connectionsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(listConnections())
  }),
)

// Returns the provider's sign-in URL; the browser navigates there. `target` picks which registered
// redirect URL to use: 'local' when the app is open at 127.0.0.1, otherwise the public tunnel.
connectionsRouter.post(
  '/:provider/start',
  asyncHandler(async (req, res) => {
    res.json(await startConnection(req.params.provider, req.body?.target))
  }),
)

connectionsRouter.post(
  '/:provider/check',
  asyncHandler(async (req, res) => {
    res.json(await checkConnection(req.params.provider))
  }),
)

connectionsRouter.delete(
  '/:provider',
  asyncHandler(async (req, res) => {
    res.json(disconnectConnection(req.params.provider))
  }),
)

function providerParam(value: unknown): ProviderId | undefined {
  return typeof value === 'string' && isProviderId(value) ? value : undefined
}

// The OAuth redirect lands here. It stays on Express under TanStack Start for now (it is a browser
// redirect, so it becomes a server route, not a server function, when Express goes); /start's pending
// sign-in is process-wide (server/lib/process-state.ts), so it finds one a server function started.
// Mounted BEFORE requireAuth: the provider's redirect carries no app session guarantee, so it is
// authenticated by the single-use `state` minted in /start instead.
export const connectionsCallbackRouter = Router()

connectionsCallbackRouter.get(
  '/:provider/callback',
  asyncHandler(async (req, res) => {
    const id = providerParam(req.params.provider)
    const state = typeof req.query.state === 'string' ? req.query.state : ''
    const code = typeof req.query.code === 'string' ? req.query.code : ''
    const pending = state ? takePending(state) : undefined
    if (!id || !pending || pending.provider !== id) {
      res.status(400).send('This sign-in link is invalid or has expired. Start again from Settings → Connections.')
      return
    }
    const providerError = typeof req.query.error === 'string' ? req.query.error : undefined
    if (providerError || !code) {
      res.redirect(appReturnUrl(id, pending.target, providerError ?? 'missing_code'))
      return
    }
    try {
      await finishSignIn(pending, code)
      res.redirect(appReturnUrl(id, pending.target))
    } catch (error) {
      Sentry.captureException(error)
      console.error(`[connections] ${id} sign-in failed:`, error)
      res.redirect(appReturnUrl(id, pending.target, error instanceof Error ? error.message : 'sign_in_failed'))
    }
  }),
)
