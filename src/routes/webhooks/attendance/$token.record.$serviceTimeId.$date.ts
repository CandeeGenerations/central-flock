import {createFileRoute} from '@tanstack/react-router'

import {webhookHandler, webhookNotFound} from '../-webhook'

// GET /webhooks/attendance/:token/record/:serviceTimeId/:date: one record's values.
const load = () => import('../../../../server/webhooks/attendance')

export const Route = createFileRoute('/webhooks/attendance/$token/record/$serviceTimeId/$date')({
  server: {
    handlers: {
      GET: webhookHandler(load, (m, {params}) =>
        m.getServiceRecord({token: params.token, serviceTimeId: params.serviceTimeId, date: params.date}),
      ),
      ANY: webhookNotFound,
    },
  },
})
