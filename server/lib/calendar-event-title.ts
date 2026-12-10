// Reads a Calendar Print Event's title the way a person does, for Bots copying Events to another
// calendar (plans/central-flock-mcp.md decision 25). A title is name line(s), an optional blank line,
// then any time line(s) — "Church Family Thanksgiving Dinner\n\n4 pm" — or a time after a slash on
// one line, "Fellowship House Bible Study / 10:30 am". A leading `* ` marks an Unconfirmed Event.

export interface EventTitle {
  /** The name alone, one line: no `* `, no time. */
  name: string
  unconfirmed: boolean
  /** The time as written, normalised ("10 am - 2 pm"), or null for an all-day Event. */
  timeText: string | null
  /** 24-hour "HH:MM" start, or null for an all-day Event. */
  start: string | null
  /** 24-hour "HH:MM" end, when the title gives one. */
  end: string | null
}

const T = String.raw`(\d{1,2})(?::(\d{2}))?`
const AMPM = String.raw`\s*(am|pm|a\.m\.|p\.m\.)`
// "4 pm", "10:30 am", "10 am - 2 pm", "10 - 11 am", "6:30pm"; the whole of a line or the part after " / ".
const TIME = new RegExp(String.raw`^${T}(?:${AMPM})?(?:\s*[-–]\s*${T}${AMPM})?$`, 'i')

function meridiem(raw: string | undefined): 'am' | 'pm' | null {
  if (!raw) return null
  return raw.toLowerCase().startsWith('a') ? 'am' : 'pm'
}

function clock(hour: string, minute: string | undefined, half: 'am' | 'pm'): string {
  let h = Number(hour) % 12
  if (half === 'pm') h += 12
  return `${String(h).padStart(2, '0')}:${minute ?? '00'}`
}

/** A time line ("10 am - 2 pm") as start and end, or null when the line isn't a time. */
export function parseTime(text: string): {timeText: string; start: string; end: string | null} | null {
  const m = TIME.exec(text.trim())
  if (!m) return null
  const [, sh, sm, sHalf, eh, em, eHalf] = m
  const endHalf = meridiem(eHalf)
  if (Number(sh) > 12 || (eh && Number(eh) > 12)) return null
  let startHalf = meridiem(sHalf)
  if (!startHalf) {
    // A bare "10" is not a time. "10 - 11 am" takes its am/pm from the end, unless that would start
    // after it ends: "11 - 1 pm" starts at 11 am.
    if (!endHalf) return null
    const flipped = endHalf === 'am' ? 'pm' : 'am'
    startHalf = clock(sh, sm, endHalf) <= clock(eh!, em, endHalf) ? endHalf : flipped
  }
  const timeText = text
    .trim()
    .toLowerCase()
    .replace(/a\.m\./g, 'am')
    .replace(/p\.m\./g, 'pm')
    .replace(/\s*[-–]\s*/g, ' - ')
    .replace(/(\d)(am|pm)/g, '$1 $2')
    .replace(/\s+/g, ' ')
  return {timeText, start: clock(sh, sm, startHalf), end: eh && endHalf ? clock(eh, em, endHalf) : null}
}

export function parseEventTitle(title: string): EventTitle {
  const unconfirmed = title.trimStart().startsWith('*')
  const lines = title
    .replace(/^\s*\*\s*/, '')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  const names: string[] = []
  let time: ReturnType<typeof parseTime> = null
  for (const line of lines) {
    const whole = parseTime(line)
    if (whole) {
      time ??= whole
      continue
    }
    const slash = line.lastIndexOf(' / ')
    const after = slash >= 0 ? parseTime(line.slice(slash + 3)) : null
    if (after) {
      time ??= after
      names.push(line.slice(0, slash).trim())
    } else {
      names.push(line)
    }
  }
  return {
    name: names.join(' ') || lines.join(' '),
    unconfirmed,
    timeText: time?.timeText ?? null,
    start: time?.start ?? null,
    end: time?.end ?? null,
  }
}
