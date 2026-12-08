// An expected failure with the status and message /api answers with: a missing row (404), a bad
// value (400), a conflict (409). Services throw it; the server-function middleware
// (server/start/server-fn.ts) turns it into that status and an Error carrying only the message (the
// CSV export routes into `{error: message}`), and neither reports it to Sentry.
export class HttpError extends Error {
  readonly status: number
  /** Extra fields Express sent next to `error` in the JSON body. Nothing sends them now. */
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
