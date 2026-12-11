import {and, eq} from 'drizzle-orm'

import {db, schema} from '../db/index.js'

// The cells of a Special Music Schedule: which Service Times it covers and its Sunday dates. Shared by
// the schedule (schedules.ts) and the Bots' tools (special-music-bots.ts), and kept apart from
// schedules.ts so the Bots' module doesn't load the reminder schedulers that file imports.

const SERVICE_TIMES_KEY = 'schedules.specialMusic.serviceTimeIds'

// Which Service Times the Special Music Schedule covers. Falls back to every
// active Sunday service if the setting is missing, so a wiped setting degrades
// to a slightly-wide schedule rather than an empty one.
export function specialMusicServiceTimeIds(): number[] {
  const raw = db.select().from(schema.settings).where(eq(schema.settings.key, SERVICE_TIMES_KEY)).get()?.value
  let configured: number[] = []
  try {
    const parsed = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) configured = parsed.filter((x): x is number => Number.isInteger(x))
  } catch {
    // fall through to the default
  }
  if (configured.length > 0) return configured
  return db
    .select({id: schema.serviceTimes.id})
    .from(schema.serviceTimes)
    .where(and(eq(schema.serviceTimes.dayOfWeek, 0), eq(schema.serviceTimes.active, true)))
    .all()
    .map((r) => r.id)
}

export function shiftDate(iso: string, deltaDays: number): string {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + deltaDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function firstSundayOnOrAfter(iso: string): string {
  const d = new Date(iso + 'T12:00:00')
  while (d.getDay() !== 0) d.setDate(d.getDate() + 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
export function parseGuests(raw: string): string[] {
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
