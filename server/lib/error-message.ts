// The message a failed request answers with: the error's own message, or the inner message of an
// Anthropic SDK error ("529 {...overloaded_error...}"). Used by asyncHandler (Express) and by the
// Start server routes and server functions, so a failure reads the same from either.
export function parseErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'Internal server error'
  const msg = error.message
  // Anthropic SDK errors: "529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"},...}"
  const jsonStart = msg.indexOf('{')
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(msg.slice(jsonStart))
      if (parsed?.error?.message) return parsed.error.message
    } catch {
      /* not JSON, fall through */
    }
  }
  return msg
}
