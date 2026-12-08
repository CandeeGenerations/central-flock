import * as Sentry from '@sentry/node'
import {inArray} from 'drizzle-orm'
import fs from 'fs'
import os from 'os'
import path from 'path'

import {db, schema} from '../db/index.js'
import {badRequest} from '../lib/http-error.js'
import {sendImage} from '../lib/mac-bridge.js'

// Send a rendered schedule image to people through Messages (mac-bridge's sendImage, which a sandbox
// only logs). POST /api/schedules/send-image and the older POST /api/nursery/send-image both use it,
// as do their server functions; `source` keeps each one's log prefix and Sentry tag.
//
// The image goes to a temp file (AppleScript's clipboard needs a POSIX path) that is removed after the
// last recipient. Recipients are sent one at a time, awaited, so a call sends each number once. In
// local mode the Messages send lock in server/services/applescript.ts (in processState) keeps a send
// from here and one from the message queue from typing into Messages at once; through cgen-api each
// send is one request. Nothing here keeps state between calls.

export interface SendScheduleImageInput {
  imageData?: string
  recipientIds?: number[]
  caption?: string
}

export interface SendImageResult {
  id: number
  name: string
  success: boolean
  error?: string
}

export type SendImageSource = 'schedules' | 'nursery'

/** The message a failed send shows, with its cause when it has one. */
export function sendFailureMessage(err: unknown): string {
  const cause = err instanceof Error ? (err.cause as unknown) : undefined
  const message =
    err instanceof Error && err.message
      ? err.message
      : typeof err === 'string' && err
        ? err
        : 'Send failed (no error message)'
  const causeMessage = cause instanceof Error ? cause.message : ''
  return causeMessage ? `${message} (${causeMessage})` : message
}

export async function sendScheduleImage(
  input: SendScheduleImageInput,
  source: SendImageSource,
): Promise<{results: SendImageResult[]}> {
  const {imageData, recipientIds, caption} = input
  if (!imageData || !Array.isArray(recipientIds) || recipientIds.length === 0) {
    throw badRequest('imageData and recipientIds are required')
  }

  // Write image to a temp file — AppleScript clipboard needs a POSIX path
  const base64 = imageData.replace(/^data:image\/\w+;base64,/, '')
  const tmpPath = path.join(os.tmpdir(), `flock-schedule-${Date.now()}.jpg`)
  fs.writeFileSync(tmpPath, Buffer.from(base64, 'base64'))

  const recipients = db
    .select({id: schema.people.id, firstName: schema.people.firstName, phoneNumber: schema.people.phoneNumber})
    .from(schema.people)
    .where(inArray(schema.people.id, recipientIds))
    .all()

  const results: SendImageResult[] = []

  try {
    for (const r of recipients) {
      if (!r.phoneNumber) {
        results.push({id: r.id, name: r.firstName || 'Unknown', success: false, error: 'No phone number'})
        continue
      }
      try {
        await sendImage(r.phoneNumber, tmpPath, caption)
        results.push({id: r.id, name: r.firstName || 'Unknown', success: true})
      } catch (err) {
        console.error(`[${source}/send-image] send to ${r.phoneNumber} failed:`, err)
        Sentry.captureException(err, {tags: {source: `${source}-send-image`}})
        results.push({id: r.id, name: r.firstName || 'Unknown', success: false, error: sendFailureMessage(err)})
      }
    }
  } finally {
    try {
      fs.unlinkSync(tmpPath)
    } catch {
      // ignore cleanup errors
    }
  }

  return {results}
}
