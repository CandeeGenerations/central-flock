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
// `ai.generated` is what the in-app generator gets back, one reply per call, in order.
const ai = vi.hoisted(() => ({key: false, reply: '', calls: 0, generated: [] as string[], systems: [] as unknown[]}))
vi.mock('../lib/anthropic-client.js', () => ({
  hasAnthropicKey: () => ai.key,
  requireAnthropicKey: () => {},
  createMessage: async (feature: string, params: {system?: unknown}) => {
    if (feature === 'devotion-generation') {
      ai.systems.push(params.system)
      return {content: [{type: 'text', text: ai.generated.shift() ?? ''}], stop_reason: 'end_turn'}
    }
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
  Object.assign(ai, {key: false, reply: '', calls: 0, generated: [], systems: []})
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

const generatedReply = (verse: string, points: string[]) =>
  `<title>A Generated Passage</title>\n<verse>${verse}</verse>\n<points>\n${points.map((p) => `- ${p}`).join('\n')}\n</points>`
const REPEATED = ['The good shepherd gives his life', 'He knows his sheep by name', 'His sheep follow his voice']
const FRESH = ['A hireling runs from the wolf', 'Jesus stays when danger comes', 'His care costs him everything']

describe('the in-app generator follows the same repeat rules', () => {
  it('flags generated pool Passages whose points repeat an earlier use, and keeps fresh ones clean', async () => {
    ai.generated = [generatedReply('John 10:11', REPEATED), generatedReply('Jn 10:11-14', FRESH)]
    const result = await pool.generatePoolPassages({count: 2})
    expect(result).toMatchObject({generated: 2, similar: 1})
    const rows = db.select().from(schema.generatedPassages).all()
    expect(rows.map((r) => r.source)).toEqual(['claude', 'claude'])
    expect(rows.map((r) => r.bibleReference)).toEqual(['John 10:11', 'John 10:11-14'])
    expect(JSON.parse(rows[0].warnings)).toMatchObject([{earlier: 'Devotion #1 (2026-01-04)', method: 'word-overlap'}])
    expect(rows[1].warnings).toBe('[]')
  })

  it('checks a later Passage in a run against an earlier one', async () => {
    ai.generated = [generatedReply('Romans 8:28', FRESH), generatedReply('Romans 8:28-29', FRESH)]
    const result = await pool.generatePoolPassages({count: 2})
    expect(result.passages[1].warnings).toMatchObject([{earlier: expect.stringMatching(/^Pool Passage #\d+$/)}])
  })

  it('gives the generator the full history, every speaker and the pool, as a cached block', async () => {
    db.insert(schema.devotions)
      .values({number: 2, date: '2026-01-05', devotionType: 'guest', guestSpeaker: 'Ann', bibleReference: 'Ruth 1:16'})
      .run()
    db.insert(schema.devotions)
      .values({number: 3, date: '2026-01-06', devotionType: 'revisit', bibleReference: 'Jonah 2:9'})
      .run()
    db.insert(schema.generatedPassages)
      .values({title: 'Pooled', bibleReference: 'Micah 6:8', talkingPoints: '- a\n- b\n- c'})
      .run()
    ai.generated = [generatedReply('Psalm 23:1', FRESH)]
    await pool.generatePoolPassages({count: 1})
    const [, history] = ai.systems[0] as {text: string; cache_control?: unknown}[]
    expect(history.cache_control).toEqual({type: 'ephemeral'})
    expect(history.text).toContain('John 10:11')
    expect(history.text).toContain('Ruth 1:16')
    expect(history.text).toContain('Micah 6:8')
    expect(history.text).not.toContain('Jonah 2:9')
  })

  it('returns warnings with a one-off Passage, and scan auto-fill leaves a repeated one in the pool', async () => {
    ai.generated = [generatedReply('John 10:11', REPEATED)]
    expect((await pool.generateOnePassage()).warnings).toHaveLength(1)
    expect(db.select().from(schema.generatedPassages).all()).toHaveLength(0)

    ai.generated = [generatedReply('John 10:11', REPEATED), generatedReply('Psalm 23:1', FRESH)]
    const pulled = await pool.pullPassagesForScan({count: 1})
    expect(pulled).toMatchObject({fromPool: 0, generated: 1, similar: 1})
    expect(pulled.passages[0].bibleReference).toBe('Psalm 23:1')
    expect(db.select().from(schema.generatedPassages).all()).toHaveLength(2)
  })
})

describe('planned dates', () => {
  // Distinct verses and points, so no repeat warnings get in the way.
  const fresh = (reference: string, over: Partial<ReturnType<typeof passage>> = {}) =>
    passage({
      reference,
      title: reference,
      talkingPoints: [`${reference} one`, `${reference} two`, `${reference} three`],
      ...over,
    })

  it('takes a plannedDate, or reads "Planned for …" from the notes', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [
      fresh('Psalm 1:1', {plannedDate: '2027-01-19'}),
      fresh('Psalm 2:1', {notes: 'Planned for Thu Jan 21, 2027 (Jan theme: Old Paths). Big idea: …'}),
      fresh('Psalm 3:1'),
      fresh('Psalm 4:1', {plannedDate: '2027-02-30'}),
    ])
    expect(results.map((r) => (r.ok ? r.plannedDate : r.problem))).toEqual([
      '2027-01-19',
      '2027-01-21',
      null,
      'Its planned date is not a YYYY-MM-DD day.',
    ])
  })

  it('puts a Passage on its planned day first and saves it from earlier days', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [
      fresh('Psalm 5:1', {plannedDate: '2027-01-21'}),
      fresh('Psalm 6:1', {plannedDate: '2027-01-19'}),
      fresh('Psalm 7:1'),
      fresh('Psalm 8:1', {plannedDate: '2027-03-01'}),
    ])
    const ids = results.map((r) => (r.ok ? r.id : 0))
    const pulled = await pool.pullPassagesForScan({dates: ['2027-01-12', '2027-01-19', '2027-01-21']})
    expect(pulled.bySlot.map((p) => p?.id)).toEqual([ids[2], ids[1], ids[0]])
    expect(pulled).toMatchObject({fromPool: 3, onPlannedDate: 2, generated: 0})
  })

  it('lets a Passage whose day has passed fill a later slot', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [fresh('Psalm 9:1', {plannedDate: '2027-01-05'})])
    const pulled = await pool.pullPassagesForScan({dates: ['2027-01-12']})
    expect(pulled.bySlot[0]?.id).toBe(results[0].ok && results[0].id)
  })

  it('sets and clears planned dates for Passages still in the pool', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [
      fresh('Psalm 10:1', {notes: 'Planned for Tue Jan 26, 2027'}),
    ])
    const id = results[0].ok ? results[0].id : 0
    expect(bots.setPlannedDatesForBot([{passageId: id, plannedDate: '2027-02-02'}]).results[0]).toMatchObject({
      ok: true,
      plannedDate: '2027-02-02',
    })
    expect(pool.listPoolPassages({}).find((p) => p.id === id)!.plannedDate).toBe('2027-02-02')
    // Cleared stays cleared, even with "Planned for …" still in the notes.
    bots.setPlannedDatesForBot([{passageId: id, plannedDate: null}])
    expect(pool.listPoolPassages({}).find((p) => p.id === id)!.plannedDate).toBeNull()
    expect(bots.setPlannedDatesForBot([{passageId: 999, plannedDate: null}]).results[0].ok).toBe(false)
  })
})

describe('subcodes', () => {
  it('adds a Passage with its subcode, then sets and clears it', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [passage({reference: 'Psalm 11:1', subcode: ' 24 '})])
    expect(results[0]).toMatchObject({ok: true, subcode: '24'})
    const id = results[0].ok ? results[0].id : 0
    expect(bots.setSubcodesForBot([{passageId: id, subcode: 'G-16'}]).results[0]).toMatchObject({
      ok: true,
      subcode: 'G-16',
    })
    expect(pool.listPoolPassages({}).find((p) => p.id === id)!.subcode).toBe('G-16')
    bots.setSubcodesForBot([{passageId: id, subcode: ''}])
    expect(pool.listPoolPassages({}).find((p) => p.id === id)!.subcode).toBeNull()
    expect(bots.setSubcodesForBot([{passageId: 999, subcode: '1'}]).results[0].ok).toBe(false)
  })

  it('refuses a Passage already given to a devotion', async () => {
    const {results} = await bots.addPassagesForBot(ORIGIN, [passage({reference: 'Psalm 12:1'})])
    const id = results[0].ok ? results[0].id : 0
    db.update(schema.generatedPassages).set({used: true}).run()
    expect(bots.setSubcodesForBot([{passageId: id, subcode: '1'}]).results[0]).toMatchObject({ok: false})
  })
})

describe('wordOverlapVerdict', () => {
  it('calls different points different', () => {
    expect(
      bots.wordOverlapVerdict('- Grace is a gift\n- Faith receives it', '- Storms test us\n- Courage grows').similar,
    ).toBe(false)
  })
})
