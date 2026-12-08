import {createFileRoute} from '@tanstack/react-router'

// GET /api/auth/status (checkAuthStatus in src/lib/api.ts): read before the app decides whether to
// show the login page, so it needs no login itself.
export const Route = createFileRoute('/api/auth/status')({
  server: {
    handlers: {
      GET: async () => (await import('../../../server/start/auth')).authStatus(),
    },
  },
})
