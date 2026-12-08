import {createFileRoute} from '@tanstack/react-router'

import {webhookNotFound} from './-webhook'

// Any other path under /webhooks: through the guard, then Express's 404.
export const Route = createFileRoute('/webhooks/$')({
  server: {
    handlers: {ANY: webhookNotFound},
  },
})
