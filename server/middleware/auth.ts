import type {NextFunction, Request, Response} from 'express'
import jwt from 'jsonwebtoken'

export const authEnabled = !!process.env.AUTH_PASSWORD_HASH && !!process.env.JWT_SECRET

function isValidApiKey(req: Request): boolean {
  const apiKey = process.env.API_KEY
  if (!apiKey) return false
  const header = req.headers['x-api-key']
  return typeof header === 'string' && header === apiKey
}

/**
 * The login check on the session cookie (the JWT the login route sets as `token`). Always true when
 * auth is off (no AUTH_PASSWORD_HASH or JWT_SECRET). Shared by requireAuth and the server-function
 * middleware (src/start.ts), which doesn't carry over the x-api-key bypass: nothing calls it.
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

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!authEnabled) return next()

  if (isValidApiKey(req)) return next()

  if (!sessionTokenValid(req.cookies?.token)) {
    res.status(401).json({error: 'Unauthorized'})
    return
  }
  next()
}
