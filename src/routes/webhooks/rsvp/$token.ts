import {createFileRoute} from '@tanstack/react-router'

import {webhookHandler, webhookNotFound} from '../-webhook'

// GET and POST /webhooks/rsvp/:token: the public RSVP page. Tokens are redacted in Sentry
// (server/lib/sentry.ts matches the URL, whichever server answered).
const load = () => import('../../../../server/webhooks/rsvp')

export const Route = createFileRoute('/webhooks/rsvp/$token')({
  server: {
    handlers: {
      GET: webhookHandler(load, (m, {params}) => m.getRsvp({token: params.token})),
      POST: webhookHandler(load, (m, {params, body}) => m.respondToRsvp({token: params.token, body})),
      ANY: webhookNotFound,
    },
  },
})
