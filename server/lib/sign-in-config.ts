import {previewEnvironmentName} from './preview-env.js'
import {isSandbox} from './sandbox.js'

// What sign-in needs from the environment (ADR 0046). The Owner is whoever reads OWNER_EMAIL.

export function ownerEmail(): string | null {
  return process.env.OWNER_EMAIL?.trim() || null
}

/** Whether this copy needs a login. Off only where OWNER_EMAIL or JWT_SECRET is unset. */
export function authEnabled(): boolean {
  return !!ownerEmail() && !!process.env.JWT_SECRET
}

/** The variables sign-in needs that are missing. */
export function missingSignInConfig(env: NodeJS.ProcessEnv = process.env): string[] {
  return ['OWNER_EMAIL', 'JWT_SECRET', 'RESEND_API_KEY'].filter((name) => !env[name]?.trim())
}

/**
 * Sign-in fails closed: wherever real data lives (production, and staging, which is a sandbox but
 * holds a copy of it), Central Flock refuses to start without its sign-in settings, so a missing
 * variable can never leave the app open. Railway keeps the previous deploy running when this one
 * won't start. Only seed-data copies may run without a login: PR environments, a local sandbox, and
 * local development.
 */
export function assertSignInConfigured(env: NodeJS.ProcessEnv = process.env, sandbox = isSandbox()): void {
  if (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') return
  if (sandbox && previewEnvironmentName(env) !== 'staging') return
  const missing = missingSignInConfig(env)
  if (missing.length === 0) return
  throw new Error(
    `Sign-in is not configured: set ${missing.join(', ')}. Central Flock will not start without a login ` +
      `outside a sandbox (RUNBOOK.md → Sign-in).`,
  )
}

/** t•••@g•••.com: enough to recognise the address, not enough to give it away. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (!local || !domain) return '•••'
  const dot = domain.lastIndexOf('.')
  const host = dot > 0 ? domain.slice(0, dot) : domain
  const tld = dot > 0 ? domain.slice(dot) : ''
  return `${local[0]}•••@${host[0]}•••${tld}`
}
