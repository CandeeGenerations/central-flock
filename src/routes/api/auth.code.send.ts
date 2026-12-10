import {createFileRoute} from '@tanstack/react-router'

// POST /api/auth/code/send (src/lib/sign-in-api.ts): emails the Owner a Sign-in Code. Rate limited.
export const Route = createFileRoute('/api/auth/code/send')({
  server: {
    handlers: {
      POST: async () => (await import('../../../server/start/auth')).codeSend(),
    },
  },
})
