import {createFileRoute} from '@tanstack/react-router'

import {webhookHandler, webhookNotFound} from '../-webhook'

// GET /webhooks/attendance/:token: session bootstrap, the recorder's name and the service times.
const load = () => import('../../../../server/webhooks/attendance')

export const Route = createFileRoute('/webhooks/attendance/$token')({
  server: {
    handlers: {
      GET: webhookHandler(load, (m, {params}) => m.getRecorderSession({token: params.token})),
      ANY: webhookNotFound,
    },
  },
})
