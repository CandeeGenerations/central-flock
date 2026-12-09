import {createFileRoute} from '@tanstack/react-router'

// POST /api/auth/passkey/verify (src/lib/sign-in-api.ts): checks a Passkey and sets the session cookie.
export const Route = createFileRoute('/api/auth/passkey/verify')({
  server: {
    handlers: {
      POST: async ({request}) => (await import('../../../server/start/auth')).passkeyVerify(request),
    },
  },
})
