// An expected refusal from a service (not found, invalid input, a conflict): its status and the
// message the client shows. Services throw it so the same check answers the same way from Express
// (asyncHandler sends `{error: message}` with the status) and from a server function (the
// middleware in src/start.ts sets the status and keeps the message). Neither reports it to Sentry.
export class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}
