/** A Standard Schema issue (Zod's included) or a plain string from a function validator. */
export function errorText(error: unknown): string | null {
  if (!error) return null
  if (typeof error === 'string') return error
  if (typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message
  return null
}
