import {createFileRoute} from '@tanstack/react-router'

// POST /api/auth/logout (logout in src/lib/api.ts): clears the session cookie.
export const Route = createFileRoute('/api/auth/logout')({
  server: {
    handlers: {
      POST: async () => (await import('../../../server/start/auth')).logout(),
    },
  },
})
