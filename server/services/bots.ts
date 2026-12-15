import {and, eq, isNotNull, isNull, lt} from 'drizzle-orm'
import crypto from 'node:crypto'

import {db, schema} from '../db/index.js'
import {BOT_AREAS, type BotArea, areasFromScope, isBotArea} from '../lib/bot-areas.js'
import {HttpError} from '../lib/http-error.js'

// Bots: outside AIs signed in to Central Flock through MCP (CONTEXT.md → Bot, schema-bots.ts,
// plans/central-flock-mcp.md). This is the OAuth 2.1 authorization server they sign in with:
// dynamic client registration, the consent screen's checks, the token endpoint (authorization code
// with PKCE, rotating refresh tokens) and revocation. The OAuth server routes (server/start/oauth.ts)
// and the consent and Settings server functions call these.
//
// Lifetimes (decision 16): a code lasts 10 minutes and is used once; an access token lasts an hour;
// a refresh token is replaced on every use and lapses after 90 days unused, so a Bot in regular use
// stays signed in until it is switched off.

const CODE_MS = 10 * 60 * 1000
export const ACCESS_TOKEN_SECONDS = 60 * 60
const REFRESH_MS = 90 * 24 * 60 * 60 * 1000
// A client that registered but was never approved is removed after a day.
const UNAPPROVED_MS = 24 * 60 * 60 * 1000

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex')
const newSecret = () => crypto.randomBytes(32).toString('base64url')
const isoNow = (now: number) => new Date(now).toISOString()

function parseAreas(json: string | null): BotArea[] {
  if (!json) return []
  try {
    const value: unknown = JSON.parse(json)
    return Array.isArray(value) ? value.filter((a): a is BotArea => typeof a === 'string' && isBotArea(a)) : []
  } catch {
    return []
  }
}

function parseUris(json: string): string[] {
  try {
    const value: unknown = JSON.parse(json)
    return Array.isArray(value) ? value.filter((u): u is string => typeof u === 'string') : []
  } catch {
    return []
  }
}

// ── Registration ─────────────────────────────────────────────────────────────────────────────────

/** An OAuth error as the token, registration and revocation endpoints answer it (RFC 6749 §5.2). */
export class OAuthError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    description: string,
  ) {
    super(description)
  }

  get body() {
    return {error: this.code, error_description: this.message}
  }
}

/** A redirect URI a Bot may register: https, or http on this machine for a local client. */
export function isAllowedRedirectUri(value: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.hash) return false
  if (url.protocol === 'https:') return true
  return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
}

/** POST /oauth/register (RFC 7591): any client may register; it is a Bot only once approved. */
export function registerBot(metadata: unknown, now = Date.now()) {
  const meta = (metadata ?? {}) as Record<string, unknown>
  const uris = meta.redirect_uris
  if (!Array.isArray(uris) || uris.length === 0 || !uris.every((u) => typeof u === 'string')) {
    throw new OAuthError(400, 'invalid_redirect_uri', 'redirect_uris must be a non-empty list of URLs')
  }
  if (!uris.every(isAllowedRedirectUri)) {
    throw new OAuthError(400, 'invalid_redirect_uri', 'Redirect URIs must use https (or http on localhost)')
  }
  const authMethod = meta.token_endpoint_auth_method ?? 'client_secret_post'
  if (authMethod !== 'none' && authMethod !== 'client_secret_post' && authMethod !== 'client_secret_basic') {
    throw new OAuthError(400, 'invalid_client_metadata', `Unsupported token_endpoint_auth_method: ${authMethod}`)
  }
  const name = typeof meta.client_name === 'string' && meta.client_name.trim() ? meta.client_name.trim() : 'Bot'

  db.delete(schema.bots)
    .where(and(isNull(schema.bots.approvedAt), lt(schema.bots.createdAt, isoNow(now - UNAPPROVED_MS))))
    .run()

  const id = crypto.randomUUID()
  const secret = authMethod === 'none' ? undefined : newSecret()
  db.insert(schema.bots)
    .values({
      id,
      name: name.slice(0, 100),
      redirectUris: JSON.stringify(uris),
      secretHash: secret ? sha256(secret) : null,
      createdAt: isoNow(now),
    })
    .run()

  return {
    client_id: id,
    ...(secret ? {client_secret: secret, client_secret_expires_at: 0} : {}),
    client_id_issued_at: Math.floor(now / 1000),
    client_name: name,
    redirect_uris: uris as string[],
    token_endpoint_auth_method: authMethod,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
  }
}

// ── Consent ──────────────────────────────────────────────────────────────────────────────────────

/** The query string of an /oauth/authorize request, as the consent page received it. */
export interface AuthorizeParams {
  response_type?: string
  client_id?: string
  redirect_uri?: string
  code_challenge?: string
  code_challenge_method?: string
  scope?: string
  state?: string
}

export type ConsentRequest =
  | {
      ok: true
      botName: string
      redirectUri: string
      areas: {id: BotArea; label: string; description: string; approved: boolean}[]
      approvedBefore: boolean
    }
  // A bad client or redirect URI: shown on the page, never redirected (RFC 6749 §4.1.2.1).
  | {ok: false; error: string}

function redirectWith(redirectUri: string, params: Record<string, string | undefined>): string {
  const url = new URL(redirectUri)
  for (const [key, value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(key, value)
  return url.toString()
}

type Bot = typeof schema.bots.$inferSelect

function findClient(params: AuthorizeParams): {error: string} | {bot: Bot; redirectUri: string} {
  if (!params.client_id) return {error: 'The request has no client_id.'}
  const bot = db.select().from(schema.bots).where(eq(schema.bots.id, params.client_id)).get()
  if (!bot) return {error: 'This app has not registered with Central Flock. Try connecting again.'}
  const registered = parseUris(bot.redirectUris)
  const redirectUri = params.redirect_uri ?? (registered.length === 1 ? registered[0] : undefined)
  if (!redirectUri || !registered.includes(redirectUri)) {
    return {error: 'The redirect address does not match what this app registered.'}
  }
  return {bot, redirectUri}
}

/** What the consent page shows for an authorize request, or why it can't go ahead. */
export function consentRequest(params: AuthorizeParams): ConsentRequest {
  const client = findClient(params)
  if ('error' in client) return {ok: false, error: client.error}
  const {bot, redirectUri} = client
  const before = parseAreas(bot.areas)
  return {
    ok: true,
    botName: bot.name,
    redirectUri,
    areas: areasFromScope(params.scope).map((id) => ({
      id,
      ...BOT_AREAS[id],
      approved: !bot.approvedAt || before.includes(id),
    })),
    approvedBefore: Boolean(bot.approvedAt && !bot.switchedOffAt),
  }
}

/**
 * The consent page's Allow or Deny. Returns where to send the browser: back to the Bot with a code
 * (Allow with at least one Area) or with access_denied. A request that is itself broken throws.
 */
export function decideConsent(params: AuthorizeParams, approved: string[] | null, now = Date.now()): string {
  const client = findClient(params)
  if ('error' in client) throw new HttpError(400, client.error)
  const {bot, redirectUri} = client
  const state = params.state

  if (params.response_type !== 'code') {
    return redirectWith(redirectUri, {error: 'unsupported_response_type', state})
  }
  if (!params.code_challenge || params.code_challenge_method !== 'S256') {
    return redirectWith(redirectUri, {
      error: 'invalid_request',
      error_description: 'PKCE with S256 is required',
      state,
    })
  }
  const asked = areasFromScope(params.scope)
  const areas = (approved ?? []).filter((a): a is BotArea => isBotArea(a) && asked.includes(a))
  if (approved === null || areas.length === 0) return redirectWith(redirectUri, {error: 'access_denied', state})

  const code = newSecret()
  db.transaction((tx) => {
    tx.update(schema.bots)
      .set({areas: JSON.stringify(areas), approvedAt: bot.approvedAt ?? isoNow(now), switchedOffAt: null})
      .where(eq(schema.bots.id, bot.id))
      .run()
    tx.insert(schema.botTokens)
      .values({
        hash: sha256(code),
        botId: bot.id,
        kind: 'code',
        areas: JSON.stringify(areas),
        expiresAt: now + CODE_MS,
        codeChallenge: params.code_challenge,
        redirectUri,
      })
      .run()
  })
  return redirectWith(redirectUri, {code, state})
}

// ── Tokens ───────────────────────────────────────────────────────────────────────────────────────

/** The client's credentials from the form body or HTTP Basic auth (RFC 6749 §2.3.1). */
export function clientCredentials(form: URLSearchParams, authorization: string | null) {
  if (authorization?.toLowerCase().startsWith('basic ')) {
    const decoded = Buffer.from(authorization.slice(6).trim(), 'base64').toString('utf8')
    const split = decoded.indexOf(':')
    if (split > 0) {
      return {
        clientId: decodeURIComponent(decoded.slice(0, split)),
        clientSecret: decodeURIComponent(decoded.slice(split + 1)),
      }
    }
  }
  return {clientId: form.get('client_id') ?? undefined, clientSecret: form.get('client_secret') ?? undefined}
}

function authenticateClient(clientId: string | undefined, clientSecret: string | undefined) {
  const bot = clientId ? db.select().from(schema.bots).where(eq(schema.bots.id, clientId)).get() : undefined
  if (!bot) throw new OAuthError(401, 'invalid_client', 'Unknown client')
  if (bot.secretHash) {
    const given = clientSecret ? sha256(clientSecret) : ''
    const ok =
      given.length === bot.secretHash.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(bot.secretHash))
    if (!ok) throw new OAuthError(401, 'invalid_client', 'Client authentication failed')
  }
  return bot
}

function takeToken(token: string | null, kind: 'code' | 'refresh', botId: string, now: number) {
  if (!token) throw new OAuthError(400, 'invalid_request', `Missing ${kind === 'code' ? 'code' : 'refresh_token'}`)
  const row = db
    .select()
    .from(schema.botTokens)
    .where(eq(schema.botTokens.hash, sha256(token)))
    .get()
  if (!row || row.kind !== kind || row.botId !== botId) throw new OAuthError(400, 'invalid_grant', 'Unknown grant')
  // Used once, whatever happens next.
  db.delete(schema.botTokens).where(eq(schema.botTokens.hash, row.hash)).run()
  if (row.expiresAt <= now) throw new OAuthError(400, 'invalid_grant', 'The grant has expired')
  return row
}

function issueTokens(botId: string, areas: BotArea[], now: number) {
  const access = newSecret()
  const refresh = newSecret()
  db.insert(schema.botTokens)
    .values([
      {
        hash: sha256(access),
        botId,
        kind: 'access',
        areas: JSON.stringify(areas),
        expiresAt: now + ACCESS_TOKEN_SECONDS * 1000,
      },
      {hash: sha256(refresh), botId, kind: 'refresh', areas: JSON.stringify(areas), expiresAt: now + REFRESH_MS},
    ])
    .run()
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: ACCESS_TOKEN_SECONDS,
    refresh_token: refresh,
    scope: areas.join(' '),
  }
}

const pkceChallenge = (verifier: string) => crypto.createHash('sha256').update(verifier).digest('base64url')

/** POST /oauth/token: the authorization code and refresh token grants. */
export function exchangeToken(form: URLSearchParams, authorization: string | null, now = Date.now()) {
  const {clientId, clientSecret} = clientCredentials(form, authorization)
  const bot = authenticateClient(clientId, clientSecret)
  if (bot.switchedOffAt || !bot.approvedAt) throw new OAuthError(400, 'invalid_grant', 'This Bot is switched off')
  const grant = form.get('grant_type')

  if (grant === 'authorization_code') {
    const row = takeToken(form.get('code'), 'code', bot.id, now)
    if (form.get('redirect_uri') && form.get('redirect_uri') !== row.redirectUri) {
      throw new OAuthError(400, 'invalid_grant', 'redirect_uri does not match the authorization request')
    }
    const verifier = form.get('code_verifier')
    if (!verifier || !row.codeChallenge || pkceChallenge(verifier) !== row.codeChallenge) {
      throw new OAuthError(400, 'invalid_grant', 'PKCE verification failed')
    }
    return issueTokens(bot.id, parseAreas(row.areas), now)
  }

  if (grant === 'refresh_token') {
    const row = takeToken(form.get('refresh_token'), 'refresh', bot.id, now)
    // Never more than the Bot holds now.
    const current = parseAreas(bot.areas)
    const areas = parseAreas(row.areas).filter((a) => current.includes(a))
    if (areas.length === 0) throw new OAuthError(400, 'invalid_grant', 'No Areas left on this grant')
    return issueTokens(bot.id, areas, now)
  }

  throw new OAuthError(400, 'unsupported_grant_type', `Unsupported grant_type: ${grant ?? '(none)'}`)
}

/** POST /oauth/revoke (RFC 7009): forgets an access or refresh token; unknown tokens are fine. */
export function revokeToken(form: URLSearchParams, authorization: string | null): void {
  const {clientId, clientSecret} = clientCredentials(form, authorization)
  const bot = authenticateClient(clientId, clientSecret)
  const token = form.get('token')
  if (!token) return
  db.delete(schema.botTokens)
    .where(and(eq(schema.botTokens.hash, sha256(token)), eq(schema.botTokens.botId, bot.id)))
    .run()
}

/** The Bot behind an MCP request's bearer token, or null. */
export interface BotGrant {
  botId: string
  /** The Bot's own name, e.g. "Grok", for activity and History wording. */
  botName: string
  areas: BotArea[]
}

/** The Bot and Areas behind an MCP request's bearer token, or null. Records the Bot's last use. */
export function verifyAccessToken(token: string, now = Date.now()): BotGrant | null {
  const row = db
    .select()
    .from(schema.botTokens)
    .where(eq(schema.botTokens.hash, sha256(token)))
    .get()
  if (!row || row.kind !== 'access' || row.expiresAt <= now) return null
  const bot = db.select().from(schema.bots).where(eq(schema.bots.id, row.botId)).get()
  if (!bot || bot.switchedOffAt) return null
  db.update(schema.bots)
    .set({lastUsedAt: isoNow(now)})
    .where(eq(schema.bots.id, bot.id))
    .run()
  const current = parseAreas(bot.areas)
  return {botId: bot.id, botName: bot.name, areas: parseAreas(row.areas).filter((a) => current.includes(a))}
}

// ── Settings ─────────────────────────────────────────────────────────────────────────────────────

export interface BotSummary {
  id: string
  name: string
  areas: {id: BotArea; label: string; description: string}[]
  approvedAt: string
  lastUsedAt: string | null
  switchedOffAt: string | null
}

/** The Shepherd's Assistant card: every approved Bot, newest first. */
export function listBots(): BotSummary[] {
  return db
    .select()
    .from(schema.bots)
    .where(isNotNull(schema.bots.approvedAt))
    .all()
    .map((bot) => ({
      id: bot.id,
      name: bot.name,
      areas: parseAreas(bot.areas).map((id) => ({id, ...BOT_AREAS[id]})),
      approvedAt: bot.approvedAt!,
      lastUsedAt: bot.lastUsedAt,
      switchedOffAt: bot.switchedOffAt,
    }))
    .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt))
}

/** Switches a Bot off: its tokens stop working at once. Approving it again switches it back on. */
export function switchOffBot(id: string, now = Date.now()): void {
  const bot = db.select().from(schema.bots).where(eq(schema.bots.id, id)).get()
  if (!bot) throw new HttpError(404, 'Bot not found')
  db.transaction((tx) => {
    tx.update(schema.bots)
      .set({switchedOffAt: isoNow(now)})
      .where(eq(schema.bots.id, id))
      .run()
    tx.delete(schema.botTokens).where(eq(schema.botTokens.botId, id)).run()
  })
}

/**
 * Removes a switched-off Bot for good: its row, any tokens left and its activity list. Changes it made
 * stay in each section's History under its name. Signing in from its app again starts over as a new Bot.
 */
export function removeBot(id: string): void {
  const bot = db.select().from(schema.bots).where(eq(schema.bots.id, id)).get()
  if (!bot) throw new HttpError(404, 'Bot not found')
  if (!bot.switchedOffAt) throw new HttpError(400, 'Switch this assistant off before removing it')
  db.transaction((tx) => {
    tx.delete(schema.botTokens).where(eq(schema.botTokens.botId, id)).run()
    tx.delete(schema.botActivity).where(eq(schema.botActivity.botId, id)).run()
    tx.delete(schema.bots).where(eq(schema.bots.id, id)).run()
  })
}
