// An expected failure with the status and message /api answers with: a missing row (404), a bad
// value (400), a conflict (409). Services throw it; asyncHandler (Express) and the server-function
// middleware (server/start/server-fn.ts) both turn it into that status and `{error: message}` (or an
// Error carrying only the message), and neither reports it to Sentry.
export class HttpError extends Error {
  readonly status: number
  /** Extra fields Express sends next to `error` in the JSON body. The client never reads them. */
  readonly extra?: Record<string, unknown>

  constructor(status: number, message: string, extra?: Record<string, unknown>) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.extra = extra
  }
}

export const notFound = (message: string) => new HttpError(404, message)
export const badRequest = (message: string) => new HttpError(400, message)
