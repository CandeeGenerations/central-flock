import jwt from 'jsonwebtoken'

export const authEnabled = !!process.env.AUTH_PASSWORD_HASH && !!process.env.JWT_SECRET

/**
 * The login check on the session cookie (the JWT the login route sets as `token`). Always true when
 * auth is off (no AUTH_PASSWORD_HASH or JWT_SECRET). Used by the server-function
 * middleware (src/start.ts) and the server routes that need a login (the CSV downloads).
 */
export function sessionTokenValid(token: unknown): boolean {
  if (!authEnabled) return true
  if (!token || typeof token !== 'string') return false
  try {
    jwt.verify(token, process.env.JWT_SECRET!)
    return true
  } catch {
    return false
  }
}
