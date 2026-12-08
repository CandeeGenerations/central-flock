import {createFileRoute} from '@tanstack/react-router'

import {singleQueryValue, webhookHandler, webhookNotFound} from './-webhook'

// GET /webhooks/nursery/day?date=YYYY-MM-DD: one day of the Nursery schedule, for the reminder bot.
// A plain (not asyncHandler) route in Express, so a failure still gets Express's bare 500.
const load = () => import('../../../server/webhooks/nursery')

export const Route = createFileRoute('/webhooks/nursery/day')({
  server: {
    handlers: {
      GET: webhookHandler(
        load,
        (m, {request}) => m.getNurseryDay({date: singleQueryValue(request, 'date')}),
        'express',
      ),
      ANY: webhookNotFound,
    },
  },
})
