/**
 * Whether a path is one record's own page (`/people/42`, `/schedules/music/7`): its only numeric segment is
 * its last. A page nested under a record (`/templates/5/edit`, `/schedules/music/7/service/9`) is not, so
 * the top bar names it by its route's `pageName` rather than by the parent record.
 */
export function isRecordPath(pathname: string): boolean {
  const segments = pathname.split('/').filter(Boolean)
  const numeric = segments.filter((s) => /^\d+$/.test(s))
  return numeric.length === 1 && /^\d+$/.test(segments.at(-1) ?? '')
}
