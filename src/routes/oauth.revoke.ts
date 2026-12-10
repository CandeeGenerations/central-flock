import {createFileRoute} from '@tanstack/react-router'

// POST /oauth/revoke: a Bot gives up a token (RFC 7009).
// Public: the Bot's own server calls it (server/start/oauth.ts).
const load = () => import('../../server/start/oauth')

export const Route = createFileRoute('/oauth/revoke')({
  server: {
    handlers: {
      POST: async ({request}) => (await load()).revoke(request),
      OPTIONS: async () => (await load()).preflight(),
    },
  },
})
