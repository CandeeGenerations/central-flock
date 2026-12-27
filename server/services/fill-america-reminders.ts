import {db, schema} from '../db/index.js'
import {badRequest} from '../lib/http-error.js'
import {findWeek, listNonReporters} from './fill-america-non-reporters.js'
import {sendMessage} from './messages.js'

// Texts a Campaign Week's non-reporters through Messages, now or at a set time. The recipients are
// the contacts of every household still missing that week's report when it is written; the
// fill_america_reminders row then lets Messages drop anyone whose household reports before it goes
// out (skipReportedRecipients). It shows in Messages like any other send.

/**
 * POST /campaigns/:id/reminders. Body: `weekNo`, `content`, an optional ISO `scheduledAt` (omitted
 * sends now) and optional `excludeIds`, people to leave out this time.
 */
export function sendNonReporterReminder(campaignId: number, body: Record<string, unknown>) {
  const {weekNo, content, scheduledAt, excludeIds = []} = body
  if (typeof content !== 'string' || !content.trim()) throw badRequest('message required')
  if (scheduledAt !== undefined && scheduledAt !== null && typeof scheduledAt !== 'string') {
    throw badRequest('scheduledAt must be a time')
  }
  if (!Array.isArray(excludeIds)) throw badRequest('excludeIds must be an array')
  const week = findWeek(campaignId, Number(weekNo))

  const exclude = new Set(excludeIds.map(Number))
  const recipientIds = [
    ...new Set(listNonReporters(campaignId, week.weekNo).households.flatMap((h) => h.contacts.map((c) => c.personId))),
  ].filter((id) => !exclude.has(id))
  if (recipientIds.length === 0) throw badRequest('nobody to text: no contact of a non-reporting household is left')

  // A send now starts before this row is written, which is fine: nothing can have changed yet.
  const result = sendMessage({content, recipientIds, scheduledAt: scheduledAt || undefined})
  db.insert(schema.fillAmericaReminders).values({messageId: result.messageId, weekId: week.id}).run()
  return result
}
