// A Passage's planned date: the day it was written for (a Bot plans a month of Passages ahead), so
// scan auto-fill can put it on that day's devotion. Stored in `planned_date`; a Passage added before
// the column, or with only "Planned for Tue Jan 19, 2027" in its notes, takes the date from the notes.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// "Planned for Tue Jan 19, 2027", "planned for January 19 2027", "Planned for: Jan 19, 2027"
const PLANNED_FOR = /planned for:?\s+(?:[a-z]{3,9}\.?,?\s+)?([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i

/** A real calendar day as YYYY-MM-DD. */
export function isPlannedDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

/** The first "Planned for <date>" in the notes, as YYYY-MM-DD, or null. */
export function plannedDateFromNotes(notes: string | null | undefined): string | null {
  const match = notes?.match(PLANNED_FOR)
  if (!match) return null
  const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase())
  if (month < 0) return null
  const iso = `${match[3]}-${String(month + 1).padStart(2, '0')}-${match[2].padStart(2, '0')}`
  return isPlannedDate(iso) ? iso : null
}

/** The stored planned date, else one read from the notes. '' is a date cleared by hand: none. */
export function plannedDateOf(row: {plannedDate: string | null; notes: string | null}): string | null {
  if (row.plannedDate === '') return null
  return row.plannedDate ?? plannedDateFromNotes(row.notes)
}
