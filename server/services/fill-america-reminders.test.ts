import Database from 'better-sqlite3'
import {generateSQLiteDrizzleJson, generateSQLiteMigration} from 'drizzle-kit/api'
import {eq} from 'drizzle-orm'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'

// Fill America non-reporter texts against an in-memory DB built from the current Drizzle schema: who
// counts as not reported, and that a scheduled reminder drops whoever reports before it goes out.
const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const nonReporters = await import('./fill-america-non-reporters.js')
const reminders = await import('./fill-america-reminders.js')
const messages = await import('./messages.js')

type Db = ReturnType<typeof drizzle<typeof schema>>
let db: Db
let ddl: string[]

beforeAll(async () => {
  ddl = await generateSQLiteMigration(await generateSQLiteDrizzleJson({}), await generateSQLiteDrizzleJson(schema))
})

beforeEach(() => {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  for (const stmt of ddl) sqlite.exec(stmt)
  db = drizzle(sqlite, {schema})
  holder.db = db
})

let phone = 100
function person(firstName: string) {
  phone++
  return db
    .insert(schema.people)
    .values({firstName, phoneNumber: `+1202555${String(phone).padStart(4, '0')}`, phoneDisplay: 'x'})
    .returning()
    .get()
}

/** A one-week campaign with three households: reported, reported zero, and blank. */
function setup() {
  const campaign = db
    .insert(schema.fillAmericaCampaigns)
    .values({title: 'FA', startDate: '2027-01-02', endDate: '2027-01-02', season: 'winter'})
    .returning()
    .get()
  const week = db
    .insert(schema.fillAmericaCampaignWeeks)
    .values({campaignId: campaign.id, weekNo: 1, weekDate: '2027-01-02'})
    .returning()
    .get()
  const people = {ann: person('Ann'), bob: person('Bob'), cal: person('Cal'), dee: person('Dee')}
  const entries: Record<string, number> = {}
  const households: [string, number[], number | null][] = [
    ['Reported', [people.ann.id], 50],
    ['Zero', [people.bob.id], 0],
    ['Blank', [people.cal.id, people.dee.id], null],
    ['Unlinked', [], null],
  ]
  households.forEach(([name, contacts, tracts], i) => {
    const h = db.insert(schema.fillAmericaHouseholds).values({name, sortOrder: i}).returning().get()
    for (const personId of contacts)
      db.insert(schema.fillAmericaHouseholdContacts).values({householdId: h.id, personId}).run()
    const entry = db
      .insert(schema.fillAmericaRosterEntries)
      .values({campaignId: campaign.id, householdId: h.id, sortOrder: i})
      .returning()
      .get()
    entries[name] = entry.id
    if (tracts !== null)
      db.insert(schema.fillAmericaTractReports).values({rosterEntryId: entry.id, weekId: week.id, tracts}).run()
  })
  return {campaign, week, people, entries}
}

describe('listNonReporters', () => {
  it('lists only blank cells; a 0 is a report', () => {
    const {campaign} = setup()
    const {households} = nonReporters.listNonReporters(campaign.id, 1)
    expect(households.map((h) => h.householdName)).toEqual(['Blank', 'Unlinked'])
    expect(households[0].contacts.map((c) => c.name)).toEqual(['Cal', 'Dee'])
    expect(households[1].contacts).toEqual([])
  })
})

describe('sendNonReporterReminder', () => {
  it('schedules to the contacts of non-reporters, less the excluded', () => {
    const {campaign, people} = setup()
    const at = new Date(Date.now() + 3_600_000).toISOString()
    const r = reminders.sendNonReporterReminder(campaign.id, {
      weekNo: 1,
      content: 'Hi {{firstName}}',
      scheduledAt: at,
      excludeIds: [people.dee.id],
    })
    expect(r.scheduled).toBe(true)
    const rows = db
      .select()
      .from(schema.messageRecipients)
      .where(eq(schema.messageRecipients.messageId, r.messageId))
      .all()
    expect(rows.map((x) => x.personId)).toEqual([people.cal.id])
    expect(rows[0].renderedContent).toBe('Hi Cal')
  })

  it('refuses when nobody is left to text', () => {
    const {campaign, people} = setup()
    expect(() =>
      reminders.sendNonReporterReminder(campaign.id, {
        weekNo: 1,
        content: 'Hi',
        scheduledAt: new Date(Date.now() + 3_600_000).toISOString(),
        excludeIds: [people.cal.id, people.dee.id],
      }),
    ).toThrow(/nobody to text/)
  })
})

describe('skipReportedRecipients', () => {
  it('skips recipients whose household reported after it was scheduled', () => {
    const {campaign, week, entries} = setup()
    const r = reminders.sendNonReporterReminder(campaign.id, {
      weekNo: 1,
      content: 'Hi',
      scheduledAt: new Date(Date.now() + 3_600_000).toISOString(),
    })
    // "Blank" reports before the send.
    db.insert(schema.fillAmericaTractReports).values({rosterEntryId: entries.Blank, weekId: week.id, tracts: 12}).run()

    expect(nonReporters.skipReportedRecipients(r.messageId)).toBe(2)
    const rows = db
      .select()
      .from(schema.messageRecipients)
      .where(eq(schema.messageRecipients.messageId, r.messageId))
      .all()
    expect(rows.every((x) => x.status === 'skipped' && x.errorMessage === 'Reported before it sent')).toBe(true)
    const msg = db.select().from(schema.messages).where(eq(schema.messages.id, r.messageId)).get()!
    expect(msg.skippedCount).toBe(2)
    expect(msg.totalRecipients).toBe(0)
  })

  it('leaves a recipient whose household is still blank', () => {
    const {campaign} = setup()
    const r = reminders.sendNonReporterReminder(campaign.id, {
      weekNo: 1,
      content: 'Hi',
      scheduledAt: new Date(Date.now() + 3_600_000).toISOString(),
    })
    expect(nonReporters.skipReportedRecipients(r.messageId)).toBe(0)
  })

  it('leaves a recipient who is not a contact of a roster household', () => {
    const {campaign, week, entries} = setup()
    const r = reminders.sendNonReporterReminder(campaign.id, {
      weekNo: 1,
      content: 'Hi',
      scheduledAt: new Date(Date.now() + 3_600_000).toISOString(),
    })
    // Edited in Messages to add a coordinator, then every household reports.
    const coordinator = person('Coordinator')
    db.insert(schema.messageRecipients).values({messageId: r.messageId, personId: coordinator.id}).run()
    db.insert(schema.fillAmericaTractReports).values({rosterEntryId: entries.Blank, weekId: week.id, tracts: 3}).run()

    expect(nonReporters.skipReportedRecipients(r.messageId)).toBe(2)
    const kept = db.select().from(schema.messageRecipients).where(eq(schema.messageRecipients.status, 'pending')).all()
    expect(kept.map((x) => x.personId)).toEqual([coordinator.id])
  })

  it('stays a reminder through cancel to draft and sending the draft again', () => {
    const {campaign, week, entries} = setup()
    const r = reminders.sendNonReporterReminder(campaign.id, {
      weekNo: 1,
      content: 'Hi',
      scheduledAt: new Date(Date.now() + 3_600_000).toISOString(),
    })
    const {draftId} = messages.cancelMessage(r.messageId)
    const draft = db.select().from(schema.drafts).where(eq(schema.drafts.id, draftId!)).get()!
    expect(draft.fillAmericaWeekId).toBe(week.id)

    // The compose page sends the draft with its week, as it does its other fields.
    const again = messages.sendMessage({
      content: draft.content,
      recipientIds: JSON.parse(draft.selectedIndividualIds!),
      scheduledAt: new Date(Date.now() + 7_200_000).toISOString(),
      fillAmericaWeekId: draft.fillAmericaWeekId,
    })
    db.insert(schema.fillAmericaTractReports).values({rosterEntryId: entries.Blank, weekId: week.id, tracts: 3}).run()
    expect(nonReporters.skipReportedRecipients(again.messageId)).toBe(2)
  })

  it('does nothing to an ordinary message', () => {
    expect(nonReporters.skipReportedRecipients(999)).toBe(0)
  })
})
