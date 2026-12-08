import {createFileRoute} from '@tanstack/react-router'

// POST /oauth/token: a Bot swaps its code, or its refresh token, for tokens.
// Public: the Bot's own server calls it (server/start/oauth.ts).
const load = () => import('../../server/start/oauth')

export const Route = createFileRoute('/oauth/token')({
  server: {
    handlers: {
      POST: async ({request}) => (await load()).token(request),
      OPTIONS: async () => (await load()).preflight(),
    },
  },
})
