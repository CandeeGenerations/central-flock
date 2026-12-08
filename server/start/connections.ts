import * as Sentry from '@sentry/node'

import {appReturnUrl, finishSignIn, takePending} from '../lib/mcp-client/oauth.js'
import {isProviderId} from '../lib/mcp-client/providers.js'

// GET /api/connections/:provider/callback (src/routes/api/connections.$provider.callback.ts): where
// Canva's and Metricool's sign-in sends the browser back. A server route, not a server function,
// since the provider calls it by URL. Public: the provider's redirect carries no guarantee of an app
// session, so the single-use `state` minted when the sign-in started is what authenticates it. The
// pending sign-in is process-wide (server/lib/process-state.ts), so it finds the one the startConnection
// server function stored. Loaded with a dynamic import from the route file.

function redirect(location: string): Response {
  return new Response(null, {status: 302, headers: {Location: location}})
}

export async function connectionCallback(request: Request, provider: string): Promise<Response> {
  const query = new URL(request.url).searchParams
  const id = isProviderId(provider) ? provider : undefined
  const state = query.get('state') ?? ''
  const code = query.get('code') ?? ''
  const pending = state ? takePending(state) : undefined
  if (!id || !pending || pending.provider !== id) {
    return new Response('This sign-in link is invalid or has expired. Start again from Settings → Connections.', {
      status: 400,
      headers: {'Content-Type': 'text/html; charset=utf-8'},
    })
  }
  const providerError = query.get('error') ?? undefined
  if (providerError || !code) return redirect(appReturnUrl(id, pending.target, providerError ?? 'missing_code'))
  try {
    await finishSignIn(pending, code)
    return redirect(appReturnUrl(id, pending.target))
  } catch (error) {
    Sentry.captureException(error)
    console.error(`[connections] ${id} sign-in failed:`, error)
    return redirect(appReturnUrl(id, pending.target, error instanceof Error ? error.message : 'sign_in_failed'))
  }
}
