import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {HttpError} from '../lib/http-error.js'
import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// A Bot's activity list (plans/central-flock-mcp.md decision 29), on a real in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const activity = await import('./bot-activity.js')
const {toolContext} = await import('../mcp/server.js')
const schema = await import('../db/schema.js')

let db: MemoryDb
let ddl: string[]

beforeAll(async () => {
  ddl = await schemaDdl()
})

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  for (const [id, name] of [
    ['grok', 'Grok'],
    ['roo', 'Roo'],
  ]) {
    db.insert(schema.bots).values({id, name, redirectUris: '[]', approvedAt: '2026-12-01T00:00:00Z'}).run()
  }
})

describe('bot activity', () => {
  it("records a tool's changes against the calling Bot, through the tool context", () => {
    const grok = toolContext({botId: 'grok', botName: 'Grok'})
    expect(grok.bot).toEqual({id: 'grok', name: 'Grok'})
    grok.recordChange('switch_specials', 'Switched Jan 10 PM and Jan 17 PM', '/special-music/62')
    grok.recordChange('create_prayer_chain_draft', 'Drafted a prayer chain')

    const page = activity.listBotActivity('grok')
    expect(page.entries.map(({tool, description, link}) => ({tool, description, link}))).toEqual([
      {tool: 'create_prayer_chain_draft', description: 'Drafted a prayer chain', link: null},
      {tool: 'switch_specials', description: 'Switched Jan 10 PM and Jan 17 PM', link: '/special-music/62'},
    ])
    expect(page.nextCursor).toBeNull()
    expect(activity.listBotActivity('roo').entries).toEqual([])
  })

  it('reads a page at a time, newest first, without repeats', () => {
    for (let i = 1; i <= 7; i++) {
      activity.recordBotActivity({botId: 'grok', tool: 't', description: `Change ${i}`})
    }
    const first = activity.listBotActivity('grok', {limit: 3})
    const second = activity.listBotActivity('grok', {cursor: first.nextCursor, limit: 3})
    const third = activity.listBotActivity('grok', {cursor: second.nextCursor, limit: 3})
    expect([...first.entries, ...second.entries, ...third.entries].map((e) => e.description)).toEqual(
      [7, 6, 5, 4, 3, 2, 1].map((i) => `Change ${i}`),
    )
    expect(third.nextCursor).toBeNull()
  })

  it('answers 404 for a Bot that does not exist', () => {
    expect(() => activity.listBotActivity('nobody')).toThrow(HttpError)
  })
})
