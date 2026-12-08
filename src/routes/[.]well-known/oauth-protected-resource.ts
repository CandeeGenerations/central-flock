import {createFileRoute} from '@tanstack/react-router'

// GET /.well-known/oauth-protected-resource: tells a Bot that /mcp signs in with this server
// (server/start/oauth.ts). The /mcp-suffixed path an MCP client asks for first is the splat beside it.
const load = () => import('../../../server/start/oauth')

export const Route = createFileRoute('/.well-known/oauth-protected-resource')({
  server: {
    handlers: {
      GET: async ({request}) => (await load()).protectedResourceMetadata(request),
      OPTIONS: async () => (await load()).preflight(),
    },
  },
})
