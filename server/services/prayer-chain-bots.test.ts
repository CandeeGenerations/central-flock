import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

// Prayer chain Drafts for Bots (plans/central-flock-mcp.md decisions 21, 26, 27), on a real in-memory database.

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const {schema} = await import('../db/index.js')
const bots = await import('./prayer-chain-bots.js')
const drafts = await import('./drafts.js')

const ORIGIN = 'https://flock.example'
let db: MemoryDb
let ddl: string[]
let prayerGroup: number
let otherGroup: number
let template: number

beforeAll(async () => {
  ddl = await schemaDdl()
})

function setUp(blanks: {name: string; type: 'text' | 'date'}[] | null, wording: string) {
  template = db
    .insert(schema.templates)
    .values({name: 'Prayer Chain', content: wording, customVariables: blanks ? JSON.stringify(blanks) : null})
    .returning()
    .get().id
  db.insert(schema.settings)
    .values([
      {key: 'prayerRequest.groupId', value: String(prayerGroup)},
      {key: 'prayerRequest.templateId', value: String(template)},
    ])
    .run()
}

function draftTo(groupIds: number[], content = 'Hand-written') {
  const draft = db.insert(schema.drafts).values({content}).returning().get()
  for (const groupId of groupIds) db.insert(schema.draftGroups).values({draftId: draft.id, groupId}).run()
  return draft.id
}

beforeEach(() => {
  db = openMemoryDb(ddl)
  holder.db = db
  prayerGroup = db.insert(schema.groups).values({name: 'Prayer Warriors'}).returning().get().id
  otherGroup = db.insert(schema.groups).values({name: 'Choir'}).returning().get().id
  db.insert(schema.globalVariables).values({name: 'pastor', value: 'Pastor Lee'}).run()
})

describe('prayer chain Drafts for Bots', () => {
  it('refuses until Prayer Request is set up', () => {
    expect(() => bots.listPrayerChainDrafts(ORIGIN)).toThrow(/not set up/)
  })

  it('starts a Draft with the template, its blanks filled, saved the way compose saves one', () => {
    setUp(
      [
        {name: 'need', type: 'text'},
        {name: 'when', type: 'date'},
      ],
      'Please pray for {{need}} on {{when}}. {{pastor}} — {{firstName}}',
    )
    const draft = bots.createPrayerChainDraft(ORIGIN, 'Grok', {
      blanks: {need: 'the Hollis family', when: '2027-01-09'},
      sendAt: '2027-01-08T19:30',
    })
    expect(draft).toMatchObject({
      text: 'Please pray for the Hollis family on January 9, 2027. Pastor Lee — {{firstName}}',
      blanks: {need: 'the Hollis family', when: '2027-01-09'},
      unfilled: [],
      sendAt: '2027-01-08T19:30',
      from: 'Grok',
      link: `${ORIGIN}/messages/compose?draftId=${draft.id}`,
    })
    const row = db.select().from(schema.drafts).all()[0]
    expect(row.content).toBe('Please pray for {{need}} on {{when}}. {{pastor}} — {{firstName}}')
    expect(row.recipientMode).toBe('group')
    expect(JSON.parse(row.templateState!)).toEqual({
      templateId: template,
      customVarValues: {need: 'the Hollis family'},
      dateValues: {when: '2027-01-09T12:00:00.000Z'},
      dateFormats: {when: 'MMMM d, yyyy'},
    })
    expect(db.select().from(schema.draftGroups).all()).toEqual([{draftId: row.id, groupId: prayerGroup}])
    // Never a scheduled message.
    expect(db.select().from(schema.messages).all()).toEqual([])
  })

  it('leaves blanks it cannot fill, and never rewrites a template’s wording', () => {
    setUp([{name: 'need', type: 'text'}], 'Please pray for {{need}}.')
    expect(bots.createPrayerChainDraft(ORIGIN, 'Grok', {})).toMatchObject({unfilled: ['need']})
    expect(() => bots.createPrayerChainDraft(ORIGIN, 'Grok', {text: 'Something else'})).toThrow(/wording is fixed/)
    expect(() => bots.createPrayerChainDraft(ORIGIN, 'Grok', {blanks: {needs: 'x'}})).toThrow(/no blank named needs/)
  })

  it('takes the whole message only when the template has no blanks', () => {
    setUp(null, 'Prayer Warriors:\n1. ')
    expect(() => bots.createPrayerChainDraft(ORIGIN, 'Grok', {})).toThrow(/give the whole message/)
    const draft = bots.createPrayerChainDraft(ORIGIN, 'Grok', {text: 'Prayer Warriors:\n1. Sister Ruth'})
    expect(draft.text).toBe('Prayer Warriors:\n1. Sister Ruth')
  })

  it('checks the suggested send time', () => {
    setUp([{name: 'need', type: 'text'}], '{{need}}')
    expect(() => bots.createPrayerChainDraft(ORIGIN, 'Grok', {sendAt: '2027-02-30T09:00'})).toThrow(/sendAt/)
  })

  it('lists only Drafts addressed to just the prayer group, including ones Tyler started', () => {
    setUp([{name: 'need', type: 'text'}], 'Pray for {{need}}')
    const mine = draftTo([prayerGroup], 'Tyler’s own')
    draftTo([otherGroup])
    draftTo([prayerGroup, otherGroup])
    const bots1 = bots.createPrayerChainDraft(ORIGIN, 'Grok', {blanks: {need: 'rain'}, sendAt: '2027-01-01T08:00'})

    const {drafts, setup} = bots.listPrayerChainDrafts(ORIGIN)
    expect(setup.group).toEqual({id: prayerGroup, name: 'Prayer Warriors', members: 0})
    expect(drafts.map((d) => [d.id, d.from])).toEqual([
      [bots1.id, 'Grok'],
      [mine, null],
    ])
  })

  it('edits a waiting Draft: merges blanks, moves the send time, and badges it', () => {
    setUp(
      [
        {name: 'need', type: 'text'},
        {name: 'who', type: 'text'},
      ],
      '{{who}}: {{need}}',
    )
    const draft = bots.createPrayerChainDraft(ORIGIN, 'Grok', {blanks: {need: 'healing'}, sendAt: '2027-01-01T08:00'})
    const {before, draft: after} = bots.updatePrayerChainDraft(ORIGIN, 'Claude', draft.id, {
      blanks: {who: 'Brother Sam'},
      sendAt: null,
    })
    expect(before.unfilled).toEqual(['who'])
    expect(after).toMatchObject({text: 'Brother Sam: healing', unfilled: [], sendAt: null, from: 'Claude'})
  })

  it('edits the text of a Tyler Draft with no template, but never another group’s Draft', () => {
    setUp([{name: 'need', type: 'text'}], '{{need}}')
    const mine = draftTo([prayerGroup])
    expect(bots.updatePrayerChainDraft(ORIGIN, 'Grok', mine, {text: 'Updated'}).draft.text).toBe('Updated')
    expect(() => bots.updatePrayerChainDraft(ORIGIN, 'Grok', mine, {blanks: {need: 'x'}})).toThrow(/no template/)

    const choir = draftTo([otherGroup])
    expect(() => bots.updatePrayerChainDraft(ORIGIN, 'Grok', choir, {text: 'x'})).toThrow(/No waiting prayer chain/)
    expect(
      db
        .select()
        .from(schema.drafts)
        .all()
        .find((d) => d.id === choir)!.content,
    ).toBe('Hand-written')
  })

  it('drops the "from <Bot>" badge once Tyler saves the Draft himself', () => {
    setUp([{name: 'need', type: 'text'}], 'Pray for {{need}}')
    const draft = bots.createPrayerChainDraft(ORIGIN, 'Grok', {blanks: {need: 'rain'}})
    const row = db.select().from(schema.drafts).all()[0]
    drafts.updateDraft(draft.id, {
      content: 'Pray for {{need}}',
      groupIds: [prayerGroup],
      templateState: row.templateState,
    })
    expect(bots.listPrayerChainDrafts(ORIGIN).drafts[0].from).toBeNull()
  })
})
