import {BOT_AREA_IDS} from '../lib/bot-areas.js'
import {hitRateLimit} from '../lib/rate-limit.js'
import {handleMcpRequest} from '../mcp/server.js'
import {OAuthError, exchangeToken, registerBot, revokeToken, verifyAccessToken} from '../services/bots.js'

// The Start side of the MCP server and the OAuth endpoints Bots sign in with
// (plans/central-flock-mcp.md): public server routes under /.well-known, /oauth and /mcp, loaded
// with a dynamic import from the route files. The consent page itself is an app page
// (src/routes/oauth.authorize.tsx), behind the normal login.
//
// Bots call these from their own servers, not from a browser holding our cookie, so every answer
// allows any origin: a token, not a cookie, is what grants access.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Mcp-Protocol-Version',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Expose-Headers': 'WWW-Authenticate',
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS, ...headers},
  })
}

/** A CORS preflight for any of these endpoints. */
export function preflight(): Response {
  return new Response(null, {status: 204, headers: CORS})
}

/**
 * This server's public origin, as the Bot reached it. Railway's proxy passes the public host and
 * scheme in X-Forwarded-*, so each environment names itself (production, a PR environment, local).
 */
export function publicOrigin(request: Request): string {
  const url = new URL(request.url)
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() || url.protocol.replace(':', '')
  const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim() || request.headers.get('host') || url.host
  return `${proto}://${host}`
}

/** GET /.well-known/oauth-authorization-server (RFC 8414). */
export function authorizationServerMetadata(request: Request): Response {
  const origin = publicOrigin(request)
  return json({
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    revocation_endpoint: `${origin}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
    revocation_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
    scopes_supported: BOT_AREA_IDS,
  })
}

/** GET /.well-known/oauth-protected-resource[/mcp] (RFC 9728): /mcp signs in with this server. */
export function protectedResourceMetadata(request: Request): Response {
  const origin = publicOrigin(request)
  return json({
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    scopes_supported: BOT_AREA_IDS,
    bearer_methods_supported: ['header'],
    resource_name: "Central Flock — the Shepherd's Assistant",
  })
}

function limited(key: string, limit: number, windowMs: number): Response | null {
  const {totalHits, resetTime} = hitRateLimit(key, windowMs)
  if (totalHits <= limit) return null
  const retry = String(Math.max(0, Math.ceil((resetTime - Date.now()) / 1000)))
  return json({error: 'slow_down', error_description: 'Too many requests'}, 429, {'Retry-After': retry})
}

function oauthFailure(error: unknown): Response {
  if (error instanceof OAuthError) return json(error.body, error.status)
  console.error('OAuth endpoint failed:', error)
  return json({error: 'server_error'}, 500)
}

/** POST /oauth/register (RFC 7591). Open to anyone, so limited; a registration is not access. */
export async function register(request: Request): Promise<Response> {
  const refusal = limited('oauth-register', 20, 60 * 60 * 1000)
  if (refusal) return refusal
  try {
    const metadata = await request.json().catch(() => {
      throw new OAuthError(400, 'invalid_client_metadata', 'The body must be JSON')
    })
    return json(registerBot(metadata), 201)
  } catch (error) {
    return oauthFailure(error)
  }
}

/** The form body of a token or revocation request (JSON is accepted too). */
async function readForm(request: Request): Promise<URLSearchParams> {
  const type = request.headers.get('content-type') ?? ''
  if (type.includes('application/json')) {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    return new URLSearchParams(
      Object.entries(body ?? {}).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v] as [string, string]] : [])),
    )
  }
  return new URLSearchParams(await request.text())
}

/** POST /oauth/token. */
export async function token(request: Request): Promise<Response> {
  const refusal = limited('oauth-token', 60, 60 * 1000)
  if (refusal) return refusal
  try {
    return json(exchangeToken(await readForm(request), request.headers.get('authorization')))
  } catch (error) {
    return oauthFailure(error)
  }
}

/** POST /oauth/revoke (RFC 7009): always 200 for a known client, whether or not the token existed. */
export async function revoke(request: Request): Promise<Response> {
  try {
    revokeToken(await readForm(request), request.headers.get('authorization'))
    return json({})
  } catch (error) {
    return oauthFailure(error)
  }
}

/**
 * POST /mcp: a Bot's MCP request, answered with the tools its token's Areas allow. No token (or a dead
 * one) gets the 401 that sends an MCP client to sign in (MCP authorization spec, RFC 9728 §5.1).
 */
export async function mcp(request: Request): Promise<Response> {
  const origin = publicOrigin(request)
  const challenge = (error?: string) =>
    json({error: error ?? 'unauthorized', error_description: 'Sign in to Central Flock first'}, 401, {
      'WWW-Authenticate':
        `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"` +
        (error ? `, error="${error}"` : ''),
    })

  const header = request.headers.get('authorization') ?? ''
  if (!header.toLowerCase().startsWith('bearer ')) return challenge()
  const grant = verifyAccessToken(header.slice(7).trim())
  if (!grant) return challenge('invalid_token')

  const response = await handleMcpRequest(request, grant, origin)
  for (const [name, value] of Object.entries(CORS)) response.headers.set(name, value)
  return response
}

/** GET and DELETE /mcp: this server keeps no sessions or streams. */
export function mcpMethodNotAllowed(): Response {
  return json({error: 'method_not_allowed'}, 405, {Allow: 'POST, OPTIONS'})
}
