import {createFileRoute} from '@tanstack/react-router'

// POST /api/auth/code/verify (src/lib/sign-in-api.ts): checks a Sign-in Code and sets the session cookie.
export const Route = createFileRoute('/api/auth/code/verify')({
  server: {
    handlers: {
      POST: async ({request}) => (await import('../../../server/start/auth')).codeVerify(request),
    },
  },
})
