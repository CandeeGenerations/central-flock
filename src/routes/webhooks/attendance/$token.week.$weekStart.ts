import {createFileRoute} from '@tanstack/react-router'

import {webhookHandler, webhookNotFound} from '../-webhook'

// GET /webhooks/attendance/:token/week/:weekStart: every record for one week (ADR-0028).
const load = () => import('../../../../server/webhooks/attendance')

export const Route = createFileRoute('/webhooks/attendance/$token/week/$weekStart')({
  server: {
    handlers: {
      GET: webhookHandler(load, (m, {params}) => m.getWeek({token: params.token, weekStart: params.weekStart})),
      ANY: webhookNotFound,
    },
  },
})
