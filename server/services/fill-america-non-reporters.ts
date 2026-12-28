import {and, eq, inArray, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {badRequest, notFound} from '../lib/http-error.js'

// Fill America's non-reporters: the Households on a Campaign's roster whose Tract Report for one
// Campaign Week is still blank, and the Contacts who get their texts. A 0 is a report (they went
// out and say so); only a blank cell is "hasn't reported". Kept apart from fill-america.ts because
// Messages calls skipReportedRecipients when a reminder goes out, and Messages must not load the
// reminder sender (fill-america-reminders.ts), which loads Messages.

export interface NonReporterContact {
  personId: number
  name: string
  phoneDisplay: string | null
  /** Inactive and do-not-contact people are listed but skipped when it sends. */
  status: 'active' | 'inactive' | 'do_not_contact'
}

export interface NonReporter {
  householdId: number
  householdName: string
  contacts: NonReporterContact[]
}

const fullName = (p: {firstName: string | null; lastName: string | null}) =>
  [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Unknown'

/** A Campaign Week, by campaign and week number. */
export function findWeek(campaignId: number, weekNo: number) {
  if (!Number.isInteger(campaignId) || !Number.isInteger(weekNo)) throw badRequest('bad id')
  const week = db
    .select()
    .from(schema.fillAmericaCampaignWeeks)
    .where(
      and(
        eq(schema.fillAmericaCampaignWeeks.campaignId, campaignId),
        eq(schema.fillAmericaCampaignWeeks.weekNo, weekNo),
      ),
    )
    .get()
  if (!week) throw notFound('week not found')
  return week
}

/** Household ids on the week's campaign roster with no reported tracts that week. */
function unreportedHouseholdIds(weekId: number, campaignId: number): number[] {
  return db
    .select({householdId: schema.fillAmericaRosterEntries.householdId})
    .from(schema.fillAmericaRosterEntries)
    .where(
      sql`${schema.fillAmericaRosterEntries.campaignId} = ${campaignId} AND NOT EXISTS (
        select 1 from fill_america_tract_reports tr
        where tr.roster_entry_id = fill_america_roster_entries.id
          and tr.week_id = ${weekId}
          and tr.tracts is not null
      )`,
    )
    .all()
    .map((r) => r.householdId)
}

/** GET: the households that haven't reported for one week, roster order, each with its contacts. */
export function listNonReporters(campaignId: number, weekNo: number): {weekId: number; households: NonReporter[]} {
  const week = findWeek(campaignId, weekNo)
  const ids = unreportedHouseholdIds(week.id, campaignId)
  if (ids.length === 0) return {weekId: week.id, households: []}

  const households = db
    .select({
      householdId: schema.fillAmericaHouseholds.id,
      householdName: schema.fillAmericaHouseholds.name,
      sortOrder: schema.fillAmericaRosterEntries.sortOrder,
    })
    .from(schema.fillAmericaRosterEntries)
    .innerJoin(
      schema.fillAmericaHouseholds,
      eq(schema.fillAmericaHouseholds.id, schema.fillAmericaRosterEntries.householdId),
    )
    .where(
      and(
        eq(schema.fillAmericaRosterEntries.campaignId, campaignId),
        inArray(schema.fillAmericaRosterEntries.householdId, ids),
      ),
    )
    .all()
    .toSorted((a, b) => a.sortOrder - b.sortOrder || a.householdName.localeCompare(b.householdName))

  const links = db
    .select({
      householdId: schema.fillAmericaHouseholdContacts.householdId,
      personId: schema.people.id,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
      phoneDisplay: schema.people.phoneDisplay,
      status: schema.people.status,
    })
    .from(schema.fillAmericaHouseholdContacts)
    .innerJoin(schema.people, eq(schema.people.id, schema.fillAmericaHouseholdContacts.personId))
    .where(inArray(schema.fillAmericaHouseholdContacts.householdId, ids))
    .all()

  return {
    weekId: week.id,
    households: households.map((h) => ({
      householdId: h.householdId,
      householdName: h.householdName,
      contacts: links
        .filter((l) => l.householdId === h.householdId)
        .map((l) => ({personId: l.personId, name: fullName(l), phoneDisplay: l.phoneDisplay, status: l.status}))
        .toSorted((a, b) => a.name.localeCompare(b.name)),
    })),
  }
}

/**
 * Called as a message starts sending. If it is a Fill America reminder, every pending recipient
 * whose households on that campaign's roster have all reported for the week is marked skipped, so a
 * scheduled reminder doesn't reach someone who reported after it was written. Anyone who isn't a
 * contact of a household on the roster (added by hand when the message was edited, say) is left
 * alone. Returns how many were skipped.
 */
export function skipReportedRecipients(messageId: number): number {
  const reminder = db
    .select({weekId: schema.fillAmericaReminders.weekId, campaignId: schema.fillAmericaCampaignWeeks.campaignId})
    .from(schema.fillAmericaReminders)
    .innerJoin(
      schema.fillAmericaCampaignWeeks,
      eq(schema.fillAmericaCampaignWeeks.id, schema.fillAmericaReminders.weekId),
    )
    .where(eq(schema.fillAmericaReminders.messageId, messageId))
    .get()
  if (!reminder) return 0

  const unreported = new Set(unreportedHouseholdIds(reminder.weekId, reminder.campaignId))
  // Each person's households on this campaign's roster.
  const householdsOf = new Map<number, number[]>()
  for (const l of db
    .select({
      personId: schema.fillAmericaHouseholdContacts.personId,
      householdId: schema.fillAmericaHouseholdContacts.householdId,
    })
    .from(schema.fillAmericaHouseholdContacts)
    .innerJoin(
      schema.fillAmericaRosterEntries,
      eq(schema.fillAmericaRosterEntries.householdId, schema.fillAmericaHouseholdContacts.householdId),
    )
    .where(eq(schema.fillAmericaRosterEntries.campaignId, reminder.campaignId))
    .all()) {
    householdsOf.set(l.personId, [...(householdsOf.get(l.personId) ?? []), l.householdId])
  }
  const hasReported = (personId: number) => {
    const hs = householdsOf.get(personId)
    return !!hs && hs.every((h) => !unreported.has(h))
  }

  const pending = db
    .select({id: schema.messageRecipients.id, personId: schema.messageRecipients.personId})
    .from(schema.messageRecipients)
    .where(and(eq(schema.messageRecipients.messageId, messageId), eq(schema.messageRecipients.status, 'pending')))
    .all()
  const reported = pending.filter((r) => hasReported(r.personId))
  if (reported.length === 0) return 0

  db.transaction((tx) => {
    tx.update(schema.messageRecipients)
      .set({status: 'skipped', errorMessage: 'Reported before it sent'})
      .where(
        inArray(
          schema.messageRecipients.id,
          reported.map((r) => r.id),
        ),
      )
      .run()
    tx.update(schema.messages)
      // Out of the total too, as a skip at creation is: totalRecipients counts only who'll be texted.
      .set({
        skippedCount: sql`skipped_count + ${reported.length}`,
        totalRecipients: sql`total_recipients - ${reported.length}`,
      })
      .where(eq(schema.messages.id, messageId))
      .run()
  })
  return reported.length
}
