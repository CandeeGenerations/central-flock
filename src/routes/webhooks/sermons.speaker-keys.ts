import {createFileRoute} from '@tanstack/react-router'

import {webhookHandler, webhookNotFound} from './-webhook'

// GET /webhooks/sermons/speaker-keys: lets the pipeline reject an unknown key before transcribing.
const load = () => import('../../../server/webhooks/sermons')

export const Route = createFileRoute('/webhooks/sermons/speaker-keys')({
  server: {
    handlers: {
      GET: webhookHandler(load, (m) => m.getSpeakerKeys()),
      ANY: webhookNotFound,
    },
  },
})
