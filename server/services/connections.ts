import {HttpError, badRequest} from '../lib/http-error.js'
import {checkConnection as checkMcpConnection} from '../lib/mcp-client/client.js'
import {hasConnectionsKey} from '../lib/mcp-client/crypto.js'
import {type RedirectTarget, startSignIn} from '../lib/mcp-client/oauth.js'
import {PROVIDERS, type ProviderId, isProviderId, missingEnv} from '../lib/mcp-client/providers.js'
import {deleteConnection, getConnectionRow, loadSecrets} from '../lib/mcp-client/store.js'

// Connections: saved sign-ins to Canva and Metricool (server/lib/mcp-client). The authenticated
// /api/connections endpoints (server/routes/connections.ts) and the Connections server functions
// (src/lib/server-fns/connections.functions.ts) call these. The OAuth callback the provider
// redirects the browser to stays an Express route (connectionsCallbackRouter).

function providerId(value: unknown): ProviderId {
  if (typeof value === 'string' && isProviderId(value)) return value
  throw new HttpError(404, 'Unknown connection')
}

function summary(id: ProviderId) {
  const provider = PROVIDERS[id]
  const missing = missingEnv(provider)
  const row = hasConnectionsKey() ? getConnectionRow(id) : undefined
  let hasTokens = false
  try {
    hasTokens = Boolean(row && loadSecrets(id).tokens?.access_token)
  } catch {
    // Undecryptable (CONNECTIONS_KEY changed) — treat as not connected; reconnecting overwrites it.
  }
  return {
    provider: id,
    label: provider.label,
    configured: missing.length === 0,
    missingEnv: missing,
    status: !hasTokens ? ('not_connected' as const) : row!.status,
    expiresAt: row?.expiresAt ?? null,
    lastCheckedAt: row?.lastCheckedAt ?? null,
    lastError: row?.lastError ?? null,
  }
}

/** GET /api/connections */
export function listConnections() {
  return (Object.keys(PROVIDERS) as ProviderId[]).map(summary)
}

/**
 * POST /api/connections/:provider/start: the provider's sign-in URL, which the browser navigates to.
 * `target` picks which registered redirect URL to use: 'local' when the app is open at 127.0.0.1,
 * otherwise the public one.
 */
export async function startConnection(provider: unknown, target: unknown): Promise<{url: string}> {
  const id = providerId(provider)
  const missing = missingEnv(PROVIDERS[id])
  if (missing.length > 0) throw badRequest(`Missing environment variables: ${missing.join(', ')}`)
  const redirectTarget: RedirectTarget = target === 'local' ? 'local' : 'public'
  return {url: await startSignIn(id, redirectTarget)}
}

/** POST /api/connections/:provider/check: try the saved sign-in, and the connection's state after. */
export async function checkConnection(provider: unknown) {
  const id = providerId(provider)
  return {...(await checkMcpConnection(id)), connection: summary(id)}
}

/** DELETE /api/connections/:provider */
export function disconnectConnection(provider: unknown): {ok: boolean} {
  const id = providerId(provider)
  deleteConnection(id)
  return {ok: true}
}
