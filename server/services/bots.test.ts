import crypto from 'node:crypto'
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'
import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'
import type {AuthorizeParams} from './bots.js'

// The OAuth server Bots sign in with (plans/central-flock-mcp.md), on a real in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const bots = await import('./bots.js')

let db: MemoryDb
let ddl: string[]

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
})

const REDIRECT = 'https://grok.com/connectors/callback'
const NOW = Date.parse('2026-12-08T12:00:00Z')
const verifier = 'a-long-enough-pkce-code-verifier-0123456789abcdef'
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url')

function register(method = 'client_secret_post') {
  return bots.registerBot({client_name: 'Grok', redirect_uris: [REDIRECT], token_endpoint_auth_method: method}, NOW)
}

function authorizeParams(clientId: string, over: Partial<AuthorizeParams> = {}): AuthorizeParams {
  return {
    response_type: 'code',
    client_id: clientId,
    redirect_uri: REDIRECT,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    scope: 'nursery:read',
    state: 'xyz',
    ...over,
  }
}

function allow(clientId: string, areas = ['nursery:read'], now = NOW) {
  const back = new URL(bots.decideConsent(authorizeParams(clientId), areas, now))
  return {
    code: back.searchParams.get('code'),
    error: back.searchParams.get('error'),
    state: back.searchParams.get('state'),
  }
}

function form(values: Record<string, string>) {
  return new URLSearchParams(values)
}

function signIn(now = NOW) {
  const client = register()
  const {code} = allow(client.client_id, ['nursery:read'], now)
  const tokens = bots.exchangeToken(
    form({
      grant_type: 'authorization_code',
      code: code!,
      code_verifier: verifier,
      redirect_uri: REDIRECT,
      client_id: client.client_id,
      client_secret: client.client_secret!,
    }),
    null,
    now,
  )
  return {client, tokens}
}

function oauthError(fn: () => unknown) {
  try {
    fn()
  } catch (error) {
    if (error instanceof bots.OAuthError) return error.code
    throw error
  }
  throw new Error('expected an OAuthError')
}

describe('registration', () => {
  it('issues a client id and, for a confidential client, a secret', () => {
    const client = register()
    expect(client.client_id).toMatch(/^[0-9a-f-]{36}$/)
    expect(client.client_secret).toBeTruthy()
    expect(register('none').client_secret).toBeUndefined()
  })

  it('refuses redirect URIs that are not https (or http on localhost)', () => {
    expect(oauthError(() => bots.registerBot({redirect_uris: ['http://evil.example/cb']}))).toBe('invalid_redirect_uri')
    expect(bots.registerBot({redirect_uris: ['http://localhost:8976/callback']}).client_id).toBeTruthy()
  })

  it('is not a Bot until approved', () => {
    register()
    expect(bots.listBots()).toEqual([])
  })
})

describe('consent', () => {
  it('lists the asked-for Areas, ticked, and refuses an unknown client or redirect without redirecting', () => {
    const client = register()
    const request = bots.consentRequest(authorizeParams(client.client_id))
    expect(request).toMatchObject({ok: true, botName: 'Grok', areas: [{id: 'nursery:read', approved: true}]})
    expect(bots.consentRequest(authorizeParams('nope')).ok).toBe(false)
    expect(bots.consentRequest(authorizeParams(client.client_id, {redirect_uri: 'https://evil.example/cb'})).ok).toBe(
      false,
    )
  })

  it('Allow returns a code with the state; Deny, or nothing ticked, returns access_denied', () => {
    const client = register()
    expect(allow(client.client_id)).toMatchObject({error: null, state: 'xyz'})
    expect(allow(client.client_id).code).toBeTruthy()
    expect(allow(client.client_id, []).error).toBe('access_denied')
    const denied = new URL(bots.decideConsent(authorizeParams(client.client_id), null, NOW))
    expect(denied.searchParams.get('error')).toBe('access_denied')
  })

  it('requires PKCE with S256', () => {
    const client = register()
    const back = new URL(
      bots.decideConsent(authorizeParams(client.client_id, {code_challenge_method: 'plain'}), ['nursery:read'], NOW),
    )
    expect(back.searchParams.get('error')).toBe('invalid_request')
  })

  it('never grants an Area the Bot did not ask for', () => {
    const client = register()
    allow(client.client_id, ['nursery:read', 'devotions:write'])
    expect(bots.listBots()[0].areas.map((a) => a.id)).toEqual(['nursery:read'])
  })
})

describe('tokens', () => {
  it('swaps a code (once, with the right PKCE verifier) for tokens that open /mcp', () => {
    const {tokens} = signIn()
    expect(tokens).toMatchObject({token_type: 'Bearer', expires_in: 3600, scope: 'nursery:read'})
    expect(bots.verifyAccessToken(tokens.access_token, NOW)).toMatchObject({areas: ['nursery:read']})
    expect(bots.listBots()[0].lastUsedAt).toBe(new Date(NOW).toISOString())
  })

  it('refuses a wrong verifier, a reused code and a wrong secret', () => {
    const client = register()
    const base = {
      grant_type: 'authorization_code',
      redirect_uri: REDIRECT,
      client_id: client.client_id,
      client_secret: client.client_secret!,
    }
    const first = allow(client.client_id).code!
    expect(oauthError(() => bots.exchangeToken(form({...base, code: first, code_verifier: 'wrong'}), null, NOW))).toBe(
      'invalid_grant',
    )
    // The failed attempt spent the code.
    expect(oauthError(() => bots.exchangeToken(form({...base, code: first, code_verifier: verifier}), null, NOW))).toBe(
      'invalid_grant',
    )
    const second = allow(client.client_id).code!
    expect(
      oauthError(() =>
        bots.exchangeToken(form({...base, code: second, code_verifier: verifier, client_secret: 'nope'}), null, NOW),
      ),
    ).toBe('invalid_client')
  })

  it('accepts the client secret through HTTP Basic auth', () => {
    const client = register('client_secret_basic')
    const code = allow(client.client_id).code!
    const basic = 'Basic ' + Buffer.from(`${client.client_id}:${client.client_secret}`).toString('base64')
    const tokens = bots.exchangeToken(
      form({grant_type: 'authorization_code', code, code_verifier: verifier}),
      basic,
      NOW,
    )
    expect(tokens.access_token).toBeTruthy()
  })

  it('expires an access token after an hour', () => {
    const {tokens} = signIn()
    expect(bots.verifyAccessToken(tokens.access_token, NOW + 3599_000)).not.toBeNull()
    expect(bots.verifyAccessToken(tokens.access_token, NOW + 3600_000)).toBeNull()
  })

  it('rotates the refresh token, and lets it lapse after 90 days unused', () => {
    const {client, tokens} = signIn()
    const refresh = (token: string, now: number) =>
      bots.exchangeToken(
        form({
          grant_type: 'refresh_token',
          refresh_token: token,
          client_id: client.client_id,
          client_secret: client.client_secret!,
        }),
        null,
        now,
      )
    const day = 24 * 60 * 60 * 1000
    const next = refresh(tokens.refresh_token, NOW + 89 * day)
    expect(oauthError(() => refresh(tokens.refresh_token, NOW + 89 * day))).toBe('invalid_grant')
    // Each use restarts the 90 days.
    const later = refresh(next.refresh_token, NOW + 170 * day)
    expect(oauthError(() => refresh(later.refresh_token, NOW + 261 * day))).toBe('invalid_grant')
  })
})

describe('switching off', () => {
  it('stops every token at once, and approving again switches the Bot back on', () => {
    const {client, tokens} = signIn()
    const id = client.client_id
    bots.switchOffBot(id, NOW)
    expect(bots.verifyAccessToken(tokens.access_token, NOW)).toBeNull()
    expect(bots.listBots()[0].switchedOffAt).toBe(new Date(NOW).toISOString())
    expect(
      oauthError(() =>
        bots.exchangeToken(
          form({
            grant_type: 'refresh_token',
            refresh_token: tokens.refresh_token,
            client_id: id,
            client_secret: client.client_secret!,
          }),
          null,
          NOW,
        ),
      ),
    ).toBe('invalid_grant')

    expect(allow(id).code).toBeTruthy()
    expect(bots.listBots()[0].switchedOffAt).toBeNull()
  })
})

describe('removing', () => {
  it('only removes a switched-off Bot, taking its tokens and activity with it', () => {
    const {client} = signIn()
    const id = client.client_id
    expect(() => bots.removeBot(id)).toThrow('Switch this assistant off')
    db.insert(schema.botActivity).values({botId: id, tool: 'add_passages', description: 'Added 2 passages'}).run()

    bots.switchOffBot(id, NOW)
    bots.removeBot(id)
    expect(bots.listBots()).toEqual([])
    expect(db.select().from(schema.botTokens).all()).toEqual([])
    expect(db.select().from(schema.botActivity).all()).toEqual([])
    expect(() => bots.removeBot(id)).toThrow('Bot not found')
  })
})
