import {createFileRoute} from '@tanstack/react-router'

// /mcp: Central Flock's MCP server, for signed-in Bots (server/mcp/server.ts, plans/central-flock-mcp.md).
// A bearer token from /oauth/token is the login here, not the session cookie: server/start/oauth.ts
// checks it on every request and answers 401 without one.
const load = () => import('../../server/start/oauth')

export const Route = createFileRoute('/mcp')({
  server: {
    handlers: {
      POST: async ({request}) => (await load()).mcp(request),
      GET: async () => (await load()).mcpMethodNotAllowed(),
      DELETE: async () => (await load()).mcpMethodNotAllowed(),
      OPTIONS: async () => (await load()).preflight(),
    },
  },
})
