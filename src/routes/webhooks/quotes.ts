import {createFileRoute} from '@tanstack/react-router'

import {webhookHandler, webhookNotFound} from './-webhook'

// POST /webhooks/quotes: ingest a quote from cgen-api (upsert by externalId).
const load = () => import('../../../server/webhooks/quotes')

export const Route = createFileRoute('/webhooks/quotes')({
  server: {
    handlers: {
      POST: webhookHandler(load, (m, {body}) => m.ingestQuote({body})),
      ANY: webhookNotFound,
    },
  },
})
