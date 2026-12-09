import {createFileRoute} from '@tanstack/react-router'

// POST /api/auth/passkey/options (src/lib/sign-in-api.ts): a Passkey sign-in's challenge. Public: it starts a session.
export const Route = createFileRoute('/api/auth/passkey/options')({
  server: {
    handlers: {
      POST: async ({request}) => (await import('../../../server/start/auth')).passkeyOptions(request),
    },
  },
})
