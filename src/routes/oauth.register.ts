import {createFileRoute} from '@tanstack/react-router'

// POST /oauth/register: a Bot registers itself before it signs in (RFC 7591).
// Public: the Bot's own server calls it (server/start/oauth.ts).
const load = () => import('../../server/start/oauth')

export const Route = createFileRoute('/oauth/register')({
  server: {
    handlers: {
      POST: async ({request}) => (await load()).register(request),
      OPTIONS: async () => (await load()).preflight(),
    },
  },
})
