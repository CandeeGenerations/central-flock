import {createServerFn} from '@tanstack/react-start'

import {inputObject} from './validate'

// The Calendar page's server functions (docs/conventions/server-functions.md), the same as
// /api/calendar, which the legacy build still calls. Not /api/calendar-print or /api/calendar-events.

export const getAvailableCalendarsFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listAvailableCalendars} = await import('../../../server/services/calendar-events')
  return listAvailableCalendars()
})

export const getCalendarEventsFn = createServerFn({method: 'GET'})
  // Any value: the service clamps it to 1–365 days, 30 when it isn't a number, as the route did.
  .validator((data: {days: number}) => ({days: inputObject(data).days}))
  .handler(async ({data}) => {
    const {getCalendarEvents} = await import('../../../server/services/calendar-events')
    return getCalendarEvents(data.days)
  })

export const syncCalendarFn = createServerFn({method: 'POST'}).handler(async () => {
  const {syncCalendarNow} = await import('../../../server/services/calendar-events')
  return syncCalendarNow()
})
