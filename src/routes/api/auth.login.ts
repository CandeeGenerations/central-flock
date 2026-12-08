import {createFileRoute} from '@tanstack/react-router'

// POST /api/auth/login {password} (login in src/lib/api.ts). Public: it is how a session starts.
export const Route = createFileRoute('/api/auth/login')({
  server: {
    handlers: {
      POST: async ({request}) => (await import('../../../server/start/auth')).login(request),
    },
  },
})
