import * as Sentry from '@sentry/node'
import {desc, eq, inArray, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {renderTemplate} from '../lib/format.js'
import {badRequest, notFound} from '../lib/http-error.js'
import {sendText} from '../lib/mac-bridge.js'
import {getGroupNames, getMessageGroupIds} from '../lib/route-helpers.js'
import {skipReportedRecipients} from './fill-america-non-reporters.js'
import {type SendJob, cancelJob, createJob, getJob} from './message-queue.js'
import {buildRsvpLinkMap, rsvpLinkFor} from './rsvp-link.js'

// Messages: history, sending and the send queue. Served by the Messages server functions
// (src/lib/server-fns/messages.functions.ts).
// A send starts processSendJob without waiting for it, so the caller answers at once; the page polls
// getMessageStatus for progress.

export interface SendMessageInput {
  content: string
  recipientIds: number[]
  excludeIds?: number[]
  groupIds?: number[]
  customVarValues?: Record<string, string>
  scheduledAt?: string
  templateState?: string
  rsvpListId?: number | null
  /** Makes it a Fill America reminder for this Campaign Week (see fill-america-non-reporters.ts). */
  fillAmericaWeekId?: number | null
}

const MESSAGE_NOT_FOUND = 'Message not found'

function findMessage(id: number) {
  const message = db.select().from(schema.messages).where(eq(schema.messages.id, id)).get()
  if (!message) throw notFound(MESSAGE_NOT_FOUND)
  return message
}

/** Start sending a message's pending recipients in the background and return its job. */
function startSend(messageId: number): SendJob {
  const job = createJob(messageId)
  void processSendJob(job)
  return job
}

// The recipients, rendered content and schedule shared by a new send and an edit of a scheduled one.
function prepareSend(input: SendMessageInput) {
  const {content, recipientIds, excludeIds = [], customVarValues, scheduledAt, rsvpListId} = input

  // Fetch global variables and merge with custom var values (custom takes precedence)
  const globals = db.select().from(schema.globalVariables).all()
  const globalVarValues = Object.fromEntries(globals.map((g) => [g.name, g.value]))
  const mergedVarValues = {...globalVarValues, ...customVarValues}

  // Get all recipients
  const recipients = db
    .select()
    .from(schema.people)
    .where(
      sql`${schema.people.id} IN (${sql.join(
        recipientIds.map((id) => sql`${id}`),
        sql`, `,
      )})`,
    )
    .all()

  const excludeSet = new Set(excludeIds)
  const activeRecipients = recipients.filter((r) => !excludeSet.has(r.id) && r.status === 'active')
  const skippedRecipients = recipients.filter((r) => excludeSet.has(r.id) || r.status !== 'active')

  const linkMap = rsvpListId
    ? buildRsvpLinkMap(
        rsvpListId,
        recipients.map((r) => r.id),
      )
    : null

  // Determine if this is a scheduled send
  let scheduledAtUtc: string | null = null
  let isScheduled = false
  if (scheduledAt) {
    const scheduledDate = new Date(scheduledAt)
    if (scheduledDate.getTime() <= Date.now()) {
      throw badRequest('Scheduled time must be in the future')
    }
    isScheduled = true
    scheduledAtUtc = scheduledDate.toISOString().replace('T', ' ').slice(0, 19)
  }

  const previewPerson = activeRecipients[0] || recipients[0]
  const renderedPreview = renderTemplate(
    content,
    previewPerson,
    mergedVarValues,
    previewPerson ? rsvpLinkFor(previewPerson.id, linkMap) : undefined,
  )
  const render = (person: (typeof recipients)[number]) =>
    renderTemplate(content, person, mergedVarValues, rsvpLinkFor(person.id, linkMap))

  return {activeRecipients, skippedRecipients, isScheduled, scheduledAtUtc, renderedPreview, render}
}

function insertRecipients(messageId: number, prepared: ReturnType<typeof prepareSend>): void {
  for (const person of prepared.activeRecipients) {
    db.insert(schema.messageRecipients)
      .values({messageId, personId: person.id, renderedContent: prepared.render(person), status: 'pending'})
      .run()
  }
  for (const person of prepared.skippedRecipients) {
    db.insert(schema.messageRecipients)
      .values({messageId, personId: person.id, renderedContent: prepared.render(person), status: 'skipped'})
      .run()
  }
}

/** POST /api/messages/send: create the message and start it now, or leave it scheduled. */
export function sendMessage(input: SendMessageInput): {messageId: number; jobId?: string; scheduled?: boolean} {
  const {content, groupIds = [], templateState, rsvpListId} = input
  const prepared = prepareSend(input)

  // Create message record
  const message = db
    .insert(schema.messages)
    .values({
      content,
      renderedPreview: prepared.renderedPreview,
      totalRecipients: prepared.activeRecipients.length,
      skippedCount: prepared.skippedRecipients.length,
      status: prepared.isScheduled ? 'scheduled' : 'pending',
      scheduledAt: prepared.scheduledAtUtc,
      templateState: templateState || null,
      rsvpListId: rsvpListId ?? null,
    })
    .returning()
    .get()

  if (groupIds.length > 0) {
    db.insert(schema.messageGroups)
      .values(groupIds.map((gid) => ({messageId: message.id, groupId: gid})))
      .run()
  }

  insertRecipients(message.id, prepared)
  if (input.fillAmericaWeekId) recordReminder(message.id, input.fillAmericaWeekId)

  if (prepared.isScheduled) return {messageId: message.id, scheduled: true}
  const job = startSend(message.id)
  return {messageId: message.id, jobId: job.id}
}

/** PUT /api/messages/:id: edit a scheduled or past-due message; without a time it sends now. */
export function updateMessage(
  messageId: number,
  input: SendMessageInput,
): {messageId: number; jobId?: string; scheduled?: boolean} {
  const message = findMessage(messageId)
  if (message.status !== 'scheduled' && message.status !== 'past_due') {
    throw badRequest('Only scheduled or past due messages can be edited')
  }

  const {content, groupIds = [], templateState, rsvpListId} = input
  const prepared = prepareSend(input)

  // Update message record
  db.update(schema.messages)
    .set({
      content,
      renderedPreview: prepared.renderedPreview,
      totalRecipients: prepared.activeRecipients.length,
      skippedCount: prepared.skippedRecipients.length,
      sentCount: 0,
      failedCount: 0,
      status: prepared.isScheduled ? 'scheduled' : 'pending',
      scheduledAt: prepared.scheduledAtUtc,
      templateState: templateState || null,
      rsvpListId: rsvpListId ?? null,
      completedAt: null,
    })
    .where(eq(schema.messages.id, messageId))
    .run()

  // Replace junction rows
  db.delete(schema.messageGroups).where(eq(schema.messageGroups.messageId, messageId)).run()
  if (groupIds.length > 0) {
    db.insert(schema.messageGroups)
      .values(groupIds.map((gid) => ({messageId, groupId: gid})))
      .run()
  }

  // Delete existing recipients and recreate
  db.delete(schema.messageRecipients).where(eq(schema.messageRecipients.messageId, messageId)).run()
  insertRecipients(messageId, prepared)

  if (prepared.isScheduled) return {messageId, scheduled: true}
  const job = startSend(messageId)
  return {messageId, jobId: job.id}
}

/** POST /api/messages/delete */
export function deleteMessages(ids: number[] | undefined): {success: boolean; deleted: number} {
  if (!ids || ids.length === 0) throw badRequest('No message IDs provided')
  for (const id of ids) {
    db.delete(schema.messages).where(eq(schema.messages.id, id)).run()
  }
  return {success: true, deleted: ids.length}
}

/** GET /api/messages: history with group names, extra recipients and, without groups, recipient names. */
export function listMessages(search?: string) {
  const messagesList = db.select().from(schema.messages).orderBy(desc(schema.messages.createdAt)).all()

  // Attach group names and extra recipient names
  let result = messagesList.map((msg) => {
    const groupIds = getMessageGroupIds(msg.id)
    const groupNames = getGroupNames(groupIds)
    let extraNames: string[] = []
    if (groupIds.length > 0) {
      const groupMemberIds = new Set(
        db
          .select({personId: schema.peopleGroups.personId})
          .from(schema.peopleGroups)
          .where(inArray(schema.peopleGroups.groupId, groupIds))
          .all()
          .map((r) => r.personId),
      )
      const recipientPersonIds = db
        .select({personId: schema.messageRecipients.personId})
        .from(schema.messageRecipients)
        .where(eq(schema.messageRecipients.messageId, msg.id))
        .all()
        .map((r) => r.personId)
      const extraIds = recipientPersonIds.filter((id) => !groupMemberIds.has(id))
      if (extraIds.length > 0) {
        extraNames = db
          .select({firstName: schema.people.firstName, lastName: schema.people.lastName})
          .from(schema.people)
          .where(inArray(schema.people.id, extraIds))
          .all()
          .map((p) => [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Unknown')
      }
    }
    // For non-group messages, fetch individual recipient names
    let recipientNames: string[] = []
    if (groupIds.length === 0) {
      recipientNames = db
        .select({firstName: schema.people.firstName, lastName: schema.people.lastName})
        .from(schema.messageRecipients)
        .innerJoin(schema.people, eq(schema.messageRecipients.personId, schema.people.id))
        .where(eq(schema.messageRecipients.messageId, msg.id))
        .all()
        .map((p) => [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Unknown')
    }
    return {...msg, groupIds, groupNames, extraNames, recipientNames}
  })

  if (search) {
    const term = search.toLowerCase()
    result = result.filter(
      (msg) =>
        msg.content.toLowerCase().includes(term) ||
        msg.groupNames.some((name) => name.toLowerCase().includes(term)) ||
        msg.status.toLowerCase().includes(term) ||
        msg.recipientNames.some((name) => name.toLowerCase().includes(term)),
    )
  }

  return result
}

/** GET /api/messages/:id */
export function getMessage(id: number) {
  const message = findMessage(id)

  const recipients = db
    .select({
      id: schema.messageRecipients.id,
      personId: schema.messageRecipients.personId,
      firstName: schema.people.firstName,
      lastName: schema.people.lastName,
      phoneDisplay: schema.people.phoneDisplay,
      renderedContent: schema.messageRecipients.renderedContent,
      status: schema.messageRecipients.status,
      errorMessage: schema.messageRecipients.errorMessage,
      sentAt: schema.messageRecipients.sentAt,
    })
    .from(schema.messageRecipients)
    .innerJoin(schema.people, eq(schema.messageRecipients.personId, schema.people.id))
    .where(eq(schema.messageRecipients.messageId, message.id))
    .all()

  const groupIds = getMessageGroupIds(message.id)
  const groupNames = getGroupNames(groupIds)

  return {...message, groupIds, groupNames, recipients}
}

/** GET /api/messages/:id/status: send progress, polled while a send runs. */
export function getMessageStatus(id: number) {
  const message = findMessage(id)
  const job = getJob(message.id)
  return {
    status: message.status,
    sentCount: message.sentCount,
    failedCount: message.failedCount,
    skippedCount: message.skippedCount,
    totalRecipients: message.totalRecipients,
    isProcessing: job?.status === 'processing',
  }
}

/** Ties a message to a Campaign Week as a Fill America reminder; a week that's gone is ignored. */
function recordReminder(messageId: number, weekId: number) {
  const week = db
    .select({id: schema.fillAmericaCampaignWeeks.id})
    .from(schema.fillAmericaCampaignWeeks)
    .where(eq(schema.fillAmericaCampaignWeeks.id, weekId))
    .get()
  if (week) db.insert(schema.fillAmericaReminders).values({messageId, weekId}).run()
}

// The draft a scheduled message goes back to (cancel) or is copied into (duplicate).
function draftFromMessage(message: typeof schema.messages.$inferSelect, extra: {scheduled: boolean}) {
  // A Fill America reminder stays one, so sending the draft again still skips who has reported.
  const reminder = db
    .select({weekId: schema.fillAmericaReminders.weekId})
    .from(schema.fillAmericaReminders)
    .where(eq(schema.fillAmericaReminders.messageId, message.id))
    .get()
  const recipients = db
    .select({personId: schema.messageRecipients.personId, status: schema.messageRecipients.status})
    .from(schema.messageRecipients)
    .where(eq(schema.messageRecipients.messageId, message.id))
    .all()

  const msgGroupIds = getMessageGroupIds(message.id)
  const hasGroups = msgGroupIds.length > 0
  const excludeIds = recipients.filter((r) => r.status === 'skipped').map((r) => r.personId)
  const selectedIndividualIds = recipients.filter((r) => r.status !== 'skipped').map((r) => r.personId)

  const draft = db
    .insert(schema.drafts)
    .values({
      content: message.content,
      recipientMode: hasGroups ? 'group' : 'individual',
      selectedIndividualIds: hasGroups ? null : JSON.stringify(selectedIndividualIds),
      excludeIds: excludeIds.length > 0 ? JSON.stringify(excludeIds) : null,
      // Cancelling a scheduled message keeps its batch settings and time; a duplicate keeps its RSVP list.
      ...(extra.scheduled
        ? {batchSize: message.batchSize, batchDelayMs: message.batchDelayMs, scheduledAt: message.scheduledAt}
        : {rsvpListId: message.rsvpListId ?? null}),
      templateState: message.templateState,
      fillAmericaWeekId: reminder?.weekId ?? null,
    })
    .returning()
    .get()

  if (hasGroups) {
    db.insert(schema.draftGroups)
      .values(msgGroupIds.map((gid) => ({draftId: draft.id, groupId: gid})))
      .run()
  }
  return draft
}

/**
 * POST /api/messages/:id/cancel: a scheduled or past-due message goes back to a draft; a send in
 * progress stops, and its pending recipients are skipped.
 */
export function cancelMessage(messageId: number): {success: boolean; draftId?: number} {
  const message = findMessage(messageId)

  // For scheduled/past_due messages, convert back to a draft
  if (message.status === 'scheduled' || message.status === 'past_due') {
    const draft = draftFromMessage(message, {scheduled: true})

    // Delete the message and its recipients
    db.delete(schema.messageRecipients).where(eq(schema.messageRecipients.messageId, messageId)).run()
    db.delete(schema.messages).where(eq(schema.messages.id, messageId)).run()

    return {success: true, draftId: draft.id}
  }

  // For sending/in-progress messages, cancel normally
  cancelJob(messageId)

  db.update(schema.messages)
    .set({status: 'cancelled', completedAt: sql`datetime('now')`})
    .where(eq(schema.messages.id, messageId))
    .run()

  // Mark pending recipients as skipped
  db.update(schema.messageRecipients)
    .set({status: 'skipped'})
    .where(sql`${schema.messageRecipients.messageId} = ${messageId} AND ${schema.messageRecipients.status} = 'pending'`)
    .run()

  return {success: true}
}

/** POST /api/messages/:id/send-now: send a scheduled or past-due message now. */
export function sendMessageNow(messageId: number): {success: boolean; jobId: string} {
  const message = findMessage(messageId)
  if (message.status !== 'scheduled' && message.status !== 'past_due') {
    throw badRequest('Message is not scheduled or past due')
  }

  db.update(schema.messages).set({status: 'pending'}).where(eq(schema.messages.id, messageId)).run()

  const job = startSend(messageId)
  return {success: true, jobId: job.id}
}

/** POST /api/messages/:id/resume: restart a send left in `sending` with no job running. */
export function resumeMessage(messageId: number): {success: boolean; jobId: string} {
  const message = findMessage(messageId)
  if (message.status !== 'sending') throw badRequest('Message is not in sending state')

  // Check if there's already an active job
  const existingJob = getJob(messageId)
  if (existingJob && existingJob.status === 'processing') throw badRequest('Message is already being processed')

  const job = startSend(messageId)
  return {success: true, jobId: job.id}
}

/** POST /api/messages/:id/resend-failed: put failed recipients back in the queue and send to them again. */
export function resendFailedRecipients(messageId: number): {success: boolean; jobId: string; resent: number} {
  const message = findMessage(messageId)
  if (message.status !== 'completed' && message.status !== 'cancelled') {
    throw badRequest('Only finished messages can resend failed recipients')
  }
  const existingJob = getJob(messageId)
  if (existingJob && existingJob.status === 'processing') throw badRequest('Message is already being processed')

  const failedFilter = sql`${schema.messageRecipients.messageId} = ${messageId} AND ${schema.messageRecipients.status} = 'failed'`
  const failed = db.select({id: schema.messageRecipients.id}).from(schema.messageRecipients).where(failedFilter).all()
  if (failed.length === 0) throw badRequest('No failed recipients to resend')

  db.transaction((tx) => {
    tx.update(schema.messageRecipients).set({status: 'pending', errorMessage: null}).where(failedFilter).run()
    tx.update(schema.messages)
      .set({
        failedCount: sql`max(failed_count - ${failed.length}, 0)`,
        status: 'pending',
        completedAt: null,
      })
      .where(eq(schema.messages.id, messageId))
      .run()
  })

  const job = startSend(messageId)
  return {success: true, jobId: job.id, resent: failed.length}
}

/** POST /api/messages/:id/duplicate: a new draft with the message's content and recipients. */
export function duplicateMessage(messageId: number) {
  const message = findMessage(messageId)
  return draftFromMessage(message, {scheduled: false})
}

export async function processSendJob(job: SendJob) {
  // A Fill America reminder drops whoever reported after it was written (scheduled ones especially).
  skipReportedRecipients(job.messageId)

  const pendingRecipients = db
    .select({
      id: schema.messageRecipients.id,
      personId: schema.messageRecipients.personId,
      phoneNumber: schema.people.phoneNumber,
      renderedContent: schema.messageRecipients.renderedContent,
    })
    .from(schema.messageRecipients)
    .innerJoin(schema.people, eq(schema.messageRecipients.personId, schema.people.id))
    .where(
      sql`${schema.messageRecipients.messageId} = ${job.messageId} AND ${schema.messageRecipients.status} = 'pending'`,
    )
    .all()

  // Update message status to sending
  db.update(schema.messages).set({status: 'sending'}).where(eq(schema.messages.id, job.messageId)).run()

  job.status = 'processing'

  for (let i = 0; i < pendingRecipients.length; i++) {
    if (job.cancelled) break

    const recipient = pendingRecipients[i]

    if (!recipient.phoneNumber) {
      db.update(schema.messageRecipients)
        .set({status: 'skipped', errorMessage: 'No phone number'})
        .where(eq(schema.messageRecipients.id, recipient.id))
        .run()
      db.update(schema.messages)
        .set({skippedCount: sql`skipped_count + 1`})
        .where(eq(schema.messages.id, job.messageId))
        .run()
      continue
    }

    try {
      await sendText(recipient.phoneNumber, recipient.renderedContent || '')

      db.update(schema.messageRecipients)
        .set({
          status: 'sent',
          sentAt: sql`datetime('now')`,
        })
        .where(eq(schema.messageRecipients.id, recipient.id))
        .run()

      db.update(schema.messages)
        .set({sentCount: sql`sent_count + 1`})
        .where(eq(schema.messages.id, job.messageId))
        .run()
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error'
      db.update(schema.messageRecipients)
        .set({
          status: 'failed',
          errorMessage: errorMsg,
        })
        .where(eq(schema.messageRecipients.id, recipient.id))
        .run()

      db.update(schema.messages)
        .set({failedCount: sql`failed_count + 1`})
        .where(eq(schema.messages.id, job.messageId))
        .run()
    }
  }

  // Update final status
  if (!job.cancelled) {
    db.update(schema.messages)
      .set({status: 'completed', completedAt: sql`datetime('now')`})
      .where(eq(schema.messages.id, job.messageId))
      .run()
  }

  // Aggregate Sentry event when send failure rate exceeds 25% — signals real
  // outages (Messages.app wedged, permissions revoked, broken template) without
  // per-recipient noise. Per ADR 0002: attach only ids/counts, never recipient
  // identities or message bodies.
  const finalCounts = db
    .select({
      total: schema.messages.totalRecipients,
      sent: schema.messages.sentCount,
      failed: schema.messages.failedCount,
    })
    .from(schema.messages)
    .where(eq(schema.messages.id, job.messageId))
    .get()
  if (finalCounts && finalCounts.total > 0 && finalCounts.failed / finalCounts.total > 0.25) {
    Sentry.captureMessage('send job failure rate exceeded threshold', {
      level: 'error',
      tags: {messageId: String(job.messageId)},
      extra: {
        total: finalCounts.total,
        sent: finalCounts.sent,
        failed: finalCounts.failed,
        rate: finalCounts.failed / finalCounts.total,
      },
    })
  }

  job.status = 'completed'
}
