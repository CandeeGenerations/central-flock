import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// A Bot adds Passages (plans/central-flock-mcp.md decisions 7–11), on a real in-memory database.
// Claude is mocked: `ai.key` says whether it's reachable and `ai.reply` is what it answers.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))
const ai = vi.hoisted(() => ({key: false, reply: '', calls: 0}))
vi.mock('../lib/anthropic-client.js', () => ({
  hasAnthropicKey: () => ai.key,
  createMessage: async () => {
    ai.calls++
    return {content: [{type: 'text', text: ai.reply}]}
  },
}))

const bots = await import('./passage-bots.js')
const pool = await import('./devotion-passage-pool.js')
const {schema} = await import('../db/index.js')

let db: MemoryDb
let ddl: string[]
const ORIGIN = 'https://flock.test'

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  Object.assign(ai, {key: false, reply: '', calls: 0})
  db.insert(schema.devotions)
    .values({
      number: 1,
      date: '2026-01-04',
      devotionType: 'guest',
      guestSpeaker: 'Tyler',
      bibleReference: 'John 10:11',
      title: 'The Good Shepherd',
      talkingPoints:
        '- The shepherd gives his life for the sheep\n- Jesus knows his sheep by name\n- We follow his voice',
    })
    .run()
})

const passage = (over: Partial<Parameters<typeof bots.addPassagesForBot>[1][number]> = {}) => ({
  reference: 'Jn 10:11-14',
  title: 'The Shepherd Who Stays',
  talkingPoints: ['A hireling runs from the wolf', 'Jesus stays when danger comes', 'His care costs him everything'],
  ...over,
})

describe('addPassagesForBot', () => {
  it('adds a Passage in canonical form, from Grok, with no warning when the points differ', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [passage()])
    expect(results[0]).toMatchObject({ok: true, reference: 'John 10:11-14', warnings: []})
    const row = db.select().from(schema.generatedPassages).get()!
    expect(row).toMatchObject({source: 'grok', warnings: '[]', bibleReference: 'John 10:11-14'})
    expect(row.talkingPoints).toBe(
      '- A hireling runs from the wolf\n- Jesus stays when danger comes\n- His care costs him everything',
    )
    expect(results[0].ok && results[0].link).toBe(`${ORIGIN}/devotions/passages/${row.id}`)
  })

  it('refuses only what is broken, and adds the rest of the batch', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [
      passage({reference: 'Hezekiah 1:1'}),
      passage({title: ' '}),
      passage({talkingPoints: ['Only', 'two']}),
      passage({reference: 'Psalm 23'}),
    ])
    expect(results.map((r) => r.ok)).toEqual([false, false, false, true])
    expect(results[2]).toMatchObject({problem: 'It needs 3 or 4 talking points, not 2.'})
    expect(db.select().from(schema.generatedPassages).all()).toHaveLength(1)
  })

  it('warns, by word overlap in a sandbox, when the points repeat an earlier use', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [
      passage({
        talkingPoints: ['The good shepherd gives his life', 'He knows his sheep by name', 'His sheep follow his voice'],
      }),
    ])
    expect(results[0]).toMatchObject({
      ok: true,
      warnings: [{kind: 'similar-points', earlier: 'Devotion #1 (2026-01-04)', method: 'word-overlap'}],
    })
    // Auto-fill skips it for a clean one; picking still lists it.
    const [clean] = (await bots.addPassagesForBot(ORIGIN, [passage({reference: 'Psalm 23'})])).results
    const pulled = await pool.pullPassagesForScan({count: 1})
    expect(pulled.passages.map((p) => p.id)).toEqual([clean.ok && clean.id])
    const warned = pool.listPoolPassages({used: 'false'}).find((p) => p.warnings.length)!
    expect(warned).toBeTruthy()

    // Saving it unchanged keeps the warning; rewriting the points clears it.
    pool.updatePoolPassage(warned.id, {title: warned.title, talkingPoints: warned.talkingPoints})
    expect(pool.listPoolPassages({}).find((p) => p.id === warned.id)!.warnings).toHaveLength(1)
    pool.updatePoolPassage(warned.id, {talkingPoints: '- Something new\n- And more\n- And last'})
    expect(pool.listPoolPassages({}).find((p) => p.id === warned.id)!.warnings).toEqual([])
  })

  it('asks Claude when it can, and takes its verdict', async () => {
    ai.key = true
    ai.reply = '<verdict n="1" similar="yes">Both say Jesus gives his life and knows his sheep.</verdict>'
    const {results} = await bots.addPassagesForBot(ORIGIN, [passage()])
    expect(ai.calls).toBe(1)
    expect(results[0]).toMatchObject({
      warnings: [{method: 'claude', reason: 'Both say Jesus gives his life and knows his sheep.'}],
    })
  })

  it('falls back to word overlap when Claude answers something unreadable', async () => {
    ai.key = true
    ai.reply = 'I think they are different.'
    const {results} = await bots.addPassagesForBot(ORIGIN, [passage()])
    expect(results[0]).toMatchObject({ok: true, warnings: []})
  })

  it('checks later Passages in a batch against earlier ones', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [
      passage({reference: 'Romans 8:28'}),
      passage({reference: 'Romans 8:28-29'}),
    ])
    expect(results[1]).toMatchObject({warnings: [{earlier: expect.stringMatching(/^Pool Passage #\d+$/)}]})
  })
})

describe('wordOverlapVerdict', () => {
  it('calls different points different', () => {
    expect(
      bots.wordOverlapVerdict('- Grace is a gift\n- Faith receives it', '- Storms test us\n- Courage grows').similar,
    ).toBe(false)
  })
})
