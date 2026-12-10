// Newest-first lists read a page at a time ("load more as you scroll"): the History slide-overs and a
// Bot's activity list (plans/central-flock-mcp.md decisions 29 and 30). A page is keyed by the id of
// the last row the caller already has, so rows added meanwhile never shift or repeat a page.

export const PAGE_SIZE = 50
const MAX_PAGE_SIZE = 200

export interface PageRequest {
  /** Return rows older than this id (the previous page's `nextCursor`); leave out for the first page. */
  cursor?: number | null
  limit?: number | null
}

export interface Page<T> {
  entries: T[]
  /** The cursor for the next page, or null when this was the last one. */
  nextCursor: number | null
}

/** A sane page size from a caller's request. */
export function pageLimit(limit: number | null | undefined): number {
  const n = Math.floor(Number(limit))
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_PAGE_SIZE) : PAGE_SIZE
}

/**
 * Turns `limit + 1` rows, read newest first, into a page: the extra row only says whether another
 * page follows.
 */
export function toPage<T extends {id: number}>(rows: T[], limit: number): Page<T> {
  const entries = rows.slice(0, limit)
  return {entries, nextCursor: rows.length > limit ? entries[entries.length - 1].id : null}
}
