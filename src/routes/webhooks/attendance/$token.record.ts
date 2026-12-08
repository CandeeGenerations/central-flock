import {createFileRoute} from '@tanstack/react-router'

import {webhookHandler, webhookNotFound} from '../-webhook'

// POST /webhooks/attendance/:token/record: a Correction or a Tally (ADR-0027).
const load = () => import('../../../../server/webhooks/attendance')

export const Route = createFileRoute('/webhooks/attendance/$token/record')({
  server: {
    handlers: {
      POST: webhookHandler(load, (m, {params, body}) => m.saveServiceRecord({token: params.token, body})),
      ANY: webhookNotFound,
    },
  },
})
