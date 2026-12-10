/**
 * The browser's answer when a passkey prompt is cancelled, dismissed or times out (WebAuthn's
 * NotAllowedError, or AbortError). Not a bug: the sign-in pages show nothing, and the query client
 * doesn't report it to Sentry.
 */
export function isPasskeyCancel(error: unknown): boolean {
  return error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'AbortError')
}
