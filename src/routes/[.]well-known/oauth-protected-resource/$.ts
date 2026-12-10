import {createFileRoute} from '@tanstack/react-router'

// GET /.well-known/oauth-protected-resource/mcp (RFC 9728 §3.1): the same answer as the bare path.
const load = () => import('../../../../server/start/oauth')

export const Route = createFileRoute('/.well-known/oauth-protected-resource/$')({
  server: {
    handlers: {
      GET: async ({request}) => (await load()).protectedResourceMetadata(request),
      OPTIONS: async () => (await load()).preflight(),
    },
  },
})
