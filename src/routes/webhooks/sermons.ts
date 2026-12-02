import {createFileRoute} from '@tanstack/react-router'

import {webhookHandler, webhookNotFound} from './-webhook'

// POST /webhooks/sermons: create the Sermon, answer 202, generate in the background.
const load = () => import('../../../server/webhooks/sermons')

export const Route = createFileRoute('/webhooks/sermons')({
  server: {
    handlers: {
      POST: webhookHandler(load, (m, {body}) => m.createSermonFromWebhook({body})),
      ANY: webhookNotFound,
    },
  },
})
