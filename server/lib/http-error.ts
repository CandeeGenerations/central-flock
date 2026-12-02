// An expected failure with the status and message /api answers with ({error: message}), thrown by a
// service so the Express route (asyncHandler) and the server function (toClientError in
// server/start/server-fn.ts) answer it the same way. Not reported to Sentry: it is not a bug.
export class HttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}
