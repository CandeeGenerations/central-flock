import jwt from 'jsonwebtoken'
import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {hitRateLimit, resetRateLimit} from '../lib/rate-limit.js'
import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// Sign-in (ADR 0046) on a real in-memory database: Sign-in Codes, the session generation, Passkey
// naming and removal. WebAuthn verification itself is @simplewebauthn/server's.

const holder = vi.hoisted(() => ({db: null as unknown, sent: [] as Array<{to: string; subject: string; text: string}>}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))
vi.mock('../lib/email.js', () => ({
  sendEmail: async (email: {to: string; subject: string; text: string}) => {
    holder.sent.push(email)
    return 'logged'
  },
}))

const signIn = await import('./sign-in.js')
const {sessionTokenValid} = await import('../middleware/auth.js')
const {schema} = await import('../db/index.js')

let db: MemoryDb
let ddl: string[]

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  holder.sent = []
  vi.stubEnv('OWNER_EMAIL', 'owner@example.com')
  vi.stubEnv('JWT_SECRET', 'test-secret')
  for (const key of ['sign-in-code-send', 'sign-in-code-wrong', 'sign-in-passkey-failed']) resetRateLimit(key)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

const NOW = Date.parse('2026-12-09T12:00:00Z')

async function sendAndReadCode(now = NOW): Promise<string> {
  await signIn.sendSignInCode(now)
  const email = holder.sent.at(-1)!
  return email.text.match(/\b(\d{6})\b/)![1]
}

describe('Sign-in Codes', () => {
  it('emails a 6-digit code to the Owner and answers with the masked address', async () => {
    const result = await signIn.sendSignInCode(NOW)
    expect(result.sentTo).toBe('o•••@e•••.com')
    expect(holder.sent).toHaveLength(1)
    expect(holder.sent[0].to).toBe('owner@example.com')
    expect(holder.sent[0].text).toMatch(/\b\d{6}\b/)
  })

  it('stores only a hash of the code', async () => {
    const code = await sendAndReadCode()
    const row = db.select().from(schema.signInCodes).get()!
    expect(row.codeHash).not.toContain(code)
  })

  it('signs in once with the right code', async () => {
    const code = await sendAndReadCode()
    expect(() => signIn.verifySignInCode(code, NOW + 1000)).not.toThrow()
    expect(() => signIn.verifySignInCode(code, NOW + 2000)).toThrow(/expired/)
  })

  it('accepts the code with spaces, as some mail apps copy it', async () => {
    const code = await sendAndReadCode()
    expect(() => signIn.verifySignInCode(`${code.slice(0, 3)} ${code.slice(3)}`, NOW)).not.toThrow()
  })

  it('refuses a code after 10 minutes', async () => {
    const code = await sendAndReadCode()
    expect(() => signIn.verifySignInCode(code, NOW + signIn.CODE_TTL_MS + 1)).toThrow(/expired/)
  })

  it('keeps the code after wrong guesses', async () => {
    const code = await sendAndReadCode()
    const wrong = code === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++) expect(() => signIn.verifySignInCode(wrong, NOW)).toThrow(/isn't right/)
    expect(() => signIn.verifySignInCode(code, NOW)).not.toThrow()
  })

  it('refuses every code after ten wrong guesses in 15 minutes, then lets the right one in', async () => {
    const code = await sendAndReadCode()
    const wrong = code === '000000' ? '111111' : '000000'
    const {limit, windowMs} = signIn.CODE_GUESS_LIMIT
    for (let i = 1; i < limit; i++) expect(() => signIn.verifySignInCode(wrong, NOW)).toThrow(/isn't right/)
    expect(() => signIn.verifySignInCode(wrong, NOW)).toThrow(/Too many wrong codes/)
    expect(() => signIn.verifySignInCode(code, NOW)).toThrow(/Too many wrong codes/)
    // A later code, once the window has passed.
    const later = await sendAndReadCode(NOW + windowMs + 1)
    expect(() => signIn.verifySignInCode(later, NOW + windowMs + 2)).not.toThrow()
  })

  it('keeps earlier codes working when a new one is sent', async () => {
    const first = await sendAndReadCode()
    await sendAndReadCode()
    await sendAndReadCode()
    expect(() => signIn.verifySignInCode(first, NOW)).not.toThrow()
    expect(db.select().from(schema.signInCodes).all()).toHaveLength(0)
  })

  it('drops expired codes when a new one is sent', async () => {
    await sendAndReadCode()
    await sendAndReadCode(NOW + signIn.CODE_TTL_MS + 1)
    expect(db.select().from(schema.signInCodes).all()).toHaveLength(1)
  })

  it('sends at most three codes in 15 minutes', async () => {
    for (let i = 0; i < signIn.CODE_SEND_LIMIT.limit; i++) await signIn.sendSignInCode(NOW)
    await expect(signIn.sendSignInCode(NOW)).rejects.toThrow(/Too many codes/)
  })

  it('needs OWNER_EMAIL', async () => {
    vi.stubEnv('OWNER_EMAIL', '')
    await expect(signIn.sendSignInCode(NOW)).rejects.toThrow(/not set up/)
  })
})

describe('sessions', () => {
  it('accepts a session from the current generation', () => {
    expect(sessionTokenValid(signIn.signSession(60_000))).toBe(true)
  })

  it('ends every older session when the generation is bumped', () => {
    const token = signIn.signSession(60_000)
    signIn.bumpSessionGeneration()
    expect(sessionTokenValid(token)).toBe(false)
    expect(sessionTokenValid(signIn.signSession(60_000))).toBe(true)
  })

  it('refuses a session from before generations (the old password login)', () => {
    const old = jwt.sign({authenticated: true}, 'test-secret', {expiresIn: 60})
    expect(sessionTokenValid(old)).toBe(false)
  })

  it('needs no session where sign-in is off', () => {
    vi.stubEnv('OWNER_EMAIL', '')
    expect(sessionTokenValid(undefined)).toBe(true)
  })
})

describe('Passkeys', () => {
  function addRow(id: string, name: string) {
    db.insert(schema.passkeys).values({id, publicKey: 'AAAA', name}).run()
  }

  it('lists, renames and removes', () => {
    addRow('a', 'iCloud Keychain')
    expect(signIn.listPasskeys().map((p) => p.name)).toEqual(['iCloud Keychain'])
    expect(signIn.renamePasskey('a', '  Tyler’s iPhone  ').name).toBe('Tyler’s iPhone')
    signIn.removePasskey('a')
    expect(signIn.listPasskeys()).toEqual([])
  })

  it('signs out every session when one is removed', () => {
    addRow('a', 'Bitwarden')
    const token = signIn.signSession(60_000)
    signIn.removePasskey('a')
    expect(sessionTokenValid(token)).toBe(false)
  })

  it('refuses an empty name and a missing passkey', () => {
    addRow('a', 'Bitwarden')
    expect(() => signIn.renamePasskey('a', '   ')).toThrow(/needs a name/)
    expect(() => signIn.removePasskey('nope')).toThrow(/not found/)
  })

  it('is named for its provider, or else for the browser and device', () => {
    expect(signIn.passkeyName('d548826e-79b4-db40-a3d8-11116f7e8349', 'anything')).toBe('Bitwarden')
    expect(signIn.passkeyName('FBFC3007-154E-4ECC-8C0B-6E020557D7BD', null)).toBe('iCloud Keychain')
    const iphone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
    expect(signIn.passkeyName('00000000-0000-0000-0000-000000000000', iphone)).toBe('Safari on iPhone')
    const macChrome =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
    expect(signIn.passkeyName(undefined, macChrome)).toBe('Chrome on Mac')
    expect(signIn.passkeyName(undefined, '')).toBe('Passkey')
  })

  it('refuses a sign-in with a passkey that is not registered', async () => {
    const rp = {rpID: 'localhost', origin: 'http://localhost:5173'}
    const {challengeToken} = await signIn.passkeySignInOptions(rp)
    await expect(signIn.verifyPasskeySignIn(rp, {response: {id: 'unknown'} as never, challengeToken})).rejects.toThrow(
      /isn't registered/,
    )
  })

  it('slows repeated failed passkey sign-ins, counting only failures', async () => {
    const rp = {rpID: 'localhost', origin: 'http://localhost:5173'}
    const {limit, windowMs, key} = signIn.PASSKEY_FAILURE_LIMIT
    for (let i = 0; i < limit; i++) hitRateLimit(key, windowMs)
    const {challengeToken} = await signIn.passkeySignInOptions(rp)
    await expect(signIn.verifyPasskeySignIn(rp, {response: {id: 'unknown'} as never, challengeToken})).rejects.toThrow(
      /Too many sign-in attempts/,
    )
  })

  it('uses each challenge once', async () => {
    const rp = {rpID: 'localhost', origin: 'http://localhost:5173'}
    const {challengeToken} = await signIn.passkeySignInOptions(rp)
    await expect(signIn.verifyPasskeySignIn(rp, {response: {id: 'x'} as never, challengeToken})).rejects.toThrow(
      /isn't registered/,
    )
    await expect(signIn.verifyPasskeySignIn(rp, {response: {id: 'x'} as never, challengeToken})).rejects.toThrow(
      /expired/,
    )
  })
})

describe('relyingPartyFor', () => {
  it("is the request's own host", () => {
    expect(signIn.relyingPartyFor(new Request('http://localhost:5173/api/auth/passkey/options'))).toEqual({
      rpID: 'localhost',
      origin: 'http://localhost:5173',
    })
  })

  it("is the forwarded host behind Railway's proxy", () => {
    const request = new Request('http://10.0.0.5:8080/api/auth/passkey/options', {
      headers: {'x-forwarded-host': 'flock.cgen.cc', 'x-forwarded-proto': 'https'},
    })
    expect(signIn.relyingPartyFor(request)).toEqual({rpID: 'flock.cgen.cc', origin: 'https://flock.cgen.cc'})
  })
})
