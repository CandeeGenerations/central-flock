/**
 * A page or page-size query value as a whole number in [1, max]. Anything that isn't a number
 * (`?page=abc`) falls back to the default instead of reaching LIMIT/OFFSET as NaN.
 */
export function pageParam(value: unknown, fallback: number, max = Infinity): number {
  const n = parseInt(String(value ?? fallback))
  return Math.min(max, Math.max(1, Number.isNaN(n) ? fallback : n))
}
