import {createFileRoute} from '@tanstack/react-router'

// GET /.well-known/oauth-authorization-server: where a Bot finds the OAuth endpoints it signs in
// with (server/start/oauth.ts, plans/central-flock-mcp.md). Public, like every OAuth endpoint.
const load = () => import('../../../server/start/oauth')

export const Route = createFileRoute('/.well-known/oauth-authorization-server')({
  server: {
    handlers: {
      GET: async ({request}) => (await load()).authorizationServerMetadata(request),
      OPTIONS: async () => (await load()).preflight(),
    },
  },
})
