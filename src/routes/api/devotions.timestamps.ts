import {createFileRoute} from '@tanstack/react-router'

import {jsonBodyHandler, requireApiAccess} from './-api-route'

// POST /api/devotions/timestamps {number, timestamp}: the devotion script on the Mac sends a Tyler
// devotion's conclusion timestamp, and this writes its YouTube description. Called with X-API-Key.
export const Route = createFileRoute('/api/devotions/timestamps')({
  server: {
    middleware: [requireApiAccess],
    handlers: {
      POST: jsonBodyHandler(async (body) => {
        const {addDevotionTimestamps} = await import('../../../server/services/devotion-records')
        return addDevotionTimestamps(body)
      }),
    },
  },
})
