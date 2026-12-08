import {createFileRoute} from '@tanstack/react-router'

// GET /api/connections/:provider/callback: the OAuth redirect from Canva or Metricool
// (server/start/connections.ts). Public; the sign-in's single-use `state` authenticates it.
export const Route = createFileRoute('/api/connections/$provider/callback')({
  server: {
    handlers: {
      GET: async ({request, params}) =>
        (await import('../../../server/start/connections')).connectionCallback(request, params.provider),
    },
  },
})
