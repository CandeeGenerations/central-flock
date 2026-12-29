import {asc} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {fetchYoutubeTranscript} from '../lib/mac-bridge.js'
import {fetchChannelSearchPage, fetchWatchPage} from '../lib/youtube-public.js'
import {suggestDevotionReference} from './bible-verses.js'
import {buildDevotionAudit} from './devotion-chain.js'
import {describeTouched, recordDevotionChange} from './devotion-history.js'
import {createDevotion} from './devotion-records.js'

// Backfilling missing devotions (the audit's missing numbers) from their YouTube uploads. Every
// devotion went up as "From the Shepherd to the Sheep - #NNN - CBC", with its air date in the
// description ("#108 - July 14, 2020"), so the page can find each one, read its date, and suggest
// its Bible reference: from a later revisit when one points back at it, otherwise from the
// transcript. Tyler reviews every row before anything is saved.

type DevotionRow = typeof schema.devotions.$inferSelect

export type BackfillCandidate = {
  number: number
  /** The Bible reference a later revisit of this number carries, when one does. */
  chainReference: string | null
  /** Later revisits that point back at this number, newest first. */
  revisitedBy: number[]
}

export type BackfillVideo = {
  number: number
  videoId: string
  title: string
  /** The air date from the description (YYYY-MM-DD), else the publish date. */
  date: string | null
  /** The publish date (YYYY-MM-DD), in the channel's own time zone. */
  publishDate: string | null
  /** True when the description's date and the publish date differ; worth a look. */
  dateMismatch: boolean
  /** The description marks it "#revisited". */
  isRevisit: boolean
  /** Null when the page didn't say. */
  hasCaptions: boolean | null
  description: string | null
}

/** Parses referencedDevotions, a JSON array of numbers (or nothing). */
function referencedNumbers(value: string | null): number[] {
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}

/** The missing numbers, each with what later revisits already say about it. */
export function buildBackfillCandidates(all: DevotionRow[], today: string): BackfillCandidate[] {
  const {missingNumbers} = buildDevotionAudit(all, today)
  const missing = new Set(missingNumbers)
  const byNumber = new Map<number, BackfillCandidate>(
    missingNumbers.map((number) => [number, {number, chainReference: null, revisitedBy: []}]),
  )

  // Newest revisit first, so its reference wins: it's the most recently checked.
  const revisits = all.filter((d) => d.devotionType === 'revisit').sort((a, b) => b.number - a.number)
  for (const revisit of revisits) {
    for (const n of referencedNumbers(revisit.referencedDevotions)) {
      if (!missing.has(n)) continue
      const candidate = byNumber.get(n)!
      candidate.revisitedBy.push(revisit.number)
      if (!candidate.chainReference && revisit.bibleReference) candidate.chainReference = revisit.bibleReference
    }
  }
  return missingNumbers.map((n) => byNumber.get(n)!)
}

export function listBackfillCandidates(): BackfillCandidate[] {
  const all = db.select().from(schema.devotions).orderBy(asc(schema.devotions.number)).all()
  return buildBackfillCandidates(all, new Date().toISOString().slice(0, 10))
}

// --- YouTube pages --------------------------------------------------------------------------------

/** The devotion number in an upload's title ("From the Shepherd to the Sheep - #108 - CBC"). */
export function titleNumber(title: string): number | null {
  const m = title.match(/#\s*0*(\d+)\b/)
  return m ? Number(m[1]) : null
}

/**
 * The search result whose title carries exactly this number, with the start of its description
 * (the result's snippet carries the "#108 - July 14, 2020" line and the "#revisited" mark).
 */
export function findVideoInSearch(
  html: string,
  number: number,
): {videoId: string; title: string; snippet: string | null} | null {
  const titles = /"text":"(From the Shepherd[^"]*)"/g
  let match: RegExpExecArray | null
  while ((match = titles.exec(html))) {
    if (titleNumber(match[1]) !== number) continue
    // The renderer names the video before its title.
    const at = html.lastIndexOf('"videoId":"', match.index)
    if (at === -1) continue
    const videoId = html.slice(at + 11, at + 22)
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) continue
    // The snippet sits later in the same renderer, before the next video starts.
    const next = html.indexOf('"videoRenderer"', match.index)
    const renderer = html.slice(match.index, next === -1 ? match.index + 20000 : next)
    const runs = renderer.match(/"descriptionSnippet":\{"runs":\[(.*?)\]\}/)?.[1] ?? ''
    const parts = [...runs.matchAll(/"text":"((?:[^"\\]|\\.)*)"/g)].map((m) => jsonString(m[1]) ?? '')
    return {videoId, title: match[1], snippet: parts.length > 0 ? parts.join('') : null}
  }
  return null
}

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

/** The air date in a description's "#108 - July 14, 2020" line, as YYYY-MM-DD. */
export function descriptionDate(description: string): string | null {
  const m = description.match(/#\s*\d+\s*-\s*([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/)
  if (!m) return null
  const month = MONTHS.indexOf(m[1].toLowerCase())
  if (month === -1) return null
  return `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`
}

/** Decodes a JSON string body (without its quotes), or null. */
function jsonString(raw: string | undefined): string | null {
  if (raw === undefined) return null
  try {
    return JSON.parse(`"${raw}"`) as string
  } catch {
    return null
  }
}

/** Decodes the few HTML entities a meta tag's content uses. */
function htmlText(raw: string | undefined): string | null {
  if (raw === undefined) return null
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/**
 * The bits of a watch page the backfill needs. The player data has the full description, the
 * publish date and the caption tracks; when YouTube leaves it out, the meta tags still carry the
 * start of the description and the date, and captions are unknown (null).
 */
export function parseWatchPage(html: string): {
  description: string | null
  publishDate: string | null
  hasCaptions: boolean | null
} {
  const description =
    jsonString(html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)?.[1]) ??
    htmlText(html.match(/<meta (?:name|property)="(?:og:)?description" content="([^"]*)"/)?.[1])
  const publishDate =
    html.match(/"publishDate":"(\d{4}-\d{2}-\d{2})/)?.[1] ??
    html.match(/itemprop="(?:datePublished|uploadDate)" content="(\d{4}-\d{2}-\d{2})/)?.[1] ??
    null
  // A bot check ("Sign in to confirm you're not a bot") still has player data, but no captions in it.
  const hasPlayer = /"playabilityStatus":\{"status":"OK"/.test(html)
  return {description, publishDate, hasCaptions: hasPlayer ? html.includes('"captionTracks"') : null}
}

/** Finds devotion `number`'s upload and reads its date. 404 when the channel has none. */
export async function lookupBackfillVideo(number: unknown): Promise<BackfillVideo> {
  const n = Number(number)
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'number is required')

  const search = await fetchChannelSearchPage(`From the Shepherd to the Sheep #${n} CBC`)
  const found = findVideoInSearch(search, n)
  if (!found) throw new HttpError(404, `No upload titled #${n} on the channel`)

  // The watch page adds the full description, the publish date and the captions, but YouTube
  // sometimes serves servers a page without them; the search snippet is enough on its own.
  let watch: ReturnType<typeof parseWatchPage> = {description: null, publishDate: null, hasCaptions: null}
  try {
    watch = parseWatchPage(await fetchWatchPage(found.videoId))
  } catch {
    // Keep what the search gave.
  }
  const description = watch.description ?? found.snippet
  const fromDescription =
    (watch.description ? descriptionDate(watch.description) : null) ??
    (found.snippet ? descriptionDate(found.snippet) : null)
  return {
    number: n,
    videoId: found.videoId,
    title: found.title,
    date: fromDescription ?? watch.publishDate,
    publishDate: watch.publishDate,
    dateMismatch: !!fromDescription && !!watch.publishDate && fromDescription !== watch.publishDate,
    isRevisit: /#revisit/i.test(description ?? ''),
    hasCaptions: watch.hasCaptions,
    // Only the full description is worth saving; the snippet is cut short.
    description: watch.description,
  }
}

/** The video's main reference and song from its transcript (a Claude call; refuses in a sandbox). */
export async function suggestBackfillReference(videoId: unknown) {
  if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId))
    throw new HttpError(400, 'videoId is required')
  // Read through the Mac: YouTube hides captions from Railway behind a bot check.
  let transcript
  try {
    transcript = await fetchYoutubeTranscript(videoId)
  } catch (err) {
    throw new HttpError(422, `No transcript: ${err instanceof Error ? err.message : 'YouTube gave none'}`)
  }
  if (transcript.length === 0) throw new HttpError(422, 'No transcript: YouTube gave none')
  const text = transcript
    .map((entry) => {
      const seconds = Math.floor(entry.offset / 1000)
      return `[${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}] ${entry.text}`
    })
    .join('\n')
  return suggestDevotionReference(text)
}

// --- Saving ---------------------------------------------------------------------------------------

export type BackfillRow = {
  number: number
  date: string
  devotionType: 'original' | 'favorite' | 'revisit'
  bibleReference: string
  songName?: string | null
  /** For a revisit: the earlier devotion it repeats. */
  revisitOf?: number | null
  youtubeDescription?: string | null
}

/** Adds the reviewed rows as finished devotions (every step done: they're already published). */
function createBackfillDevotionsUnrecorded(rows: unknown): {
  created: number[]
  failed: {number: number; error: string}[]
} {
  if (!Array.isArray(rows) || rows.length === 0) throw new HttpError(400, 'rows are required')

  const created: number[] = []
  const failed: {number: number; error: string}[] = []
  for (const row of rows as BackfillRow[]) {
    const number = Number(row?.number)
    try {
      if (!Number.isInteger(number) || number <= 0) throw new HttpError(400, 'Bad number')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(row.date ?? ''))) throw new HttpError(400, 'Pick a date')
      if (!['original', 'favorite', 'revisit'].includes(row.devotionType)) throw new HttpError(400, 'Pick a type')
      if (!String(row.bibleReference ?? '').trim()) throw new HttpError(400, 'Enter a Bible reference')
      createDevotion({
        date: row.date,
        number,
        devotionType: row.devotionType,
        bibleReference: row.bibleReference.trim(),
        songName: row.devotionType === 'revisit' ? null : row.songName?.trim() || null,
        referencedDevotions:
          row.devotionType === 'revisit' && row.revisitOf ? JSON.stringify([Number(row.revisitOf)]) : null,
        youtubeDescription: row.youtubeDescription || null,
        produced: true,
        rendered: true,
        youtube: true,
        facebookInstagram: true,
        podcast: true,
      })
      created.push(number)
    } catch (err) {
      failed.push({number, error: err instanceof Error ? err.message : 'Failed'})
    }
  }
  return {created, failed}
}

/** The Backfill page's adds, as one History Change. */
export function createBackfillDevotions(rows: unknown): {created: number[]; failed: {number: number; error: string}[]} {
  return recordDevotionChange(
    (r, t) => (t.length === 1 ? describeTouched(t) : `Backfilled ${r.created.length} devotions`),
    {ids: 'all'},
    () => createBackfillDevotionsUnrecorded(rows),
  )
}
