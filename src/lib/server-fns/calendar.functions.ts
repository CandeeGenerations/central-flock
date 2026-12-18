import {createServerFn} from '@tanstack/react-start'

import {idAndBody, idInput, idsInput, inputObject} from './validate'

// The Calendar page's server functions (docs/conventions/server-functions.md), the same as
// /api/calendar under Express. Not /api/calendar-print or /api/calendar-events.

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

// Event Types (server/services/event-types.ts): the list, its edits and the per-event pick.

export const getEventTypesFn = createServerFn({method: 'GET'}).handler(async () => {
  const {listEventTypes} = await import('../../../server/services/event-types')
  return listEventTypes()
})

export const createEventTypeFn = createServerFn({method: 'POST'})
  .validator((data: {name: string; color: string; keywords: string[]}) => inputObject(data))
  .handler(async ({data}) => {
    const {createEventType} = await import('../../../server/services/event-types')
    return createEventType(data)
  })

export const updateEventTypeFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: {name?: string; color?: string; keywords?: string[]}}) =>
    idAndBody<Record<string, unknown>>(data),
  )
  .handler(async ({data}) => {
    const {updateEventType} = await import('../../../server/services/event-types')
    return updateEventType(data.id, data.body)
  })

export const deleteEventTypeFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {deleteEventType} = await import('../../../server/services/event-types')
    return deleteEventType(data.id)
  })

export const reorderEventTypesFn = createServerFn({method: 'POST'})
  .validator((data: {ids: number[]}) => {
    const {ids} = idsInput(data)
    return {ids: ids ?? []}
  })
  .handler(async ({data}) => {
    const {reorderEventTypes} = await import('../../../server/services/event-types')
    return reorderEventTypes(data.ids)
  })

export const setEventTypePickFn = createServerFn({method: 'POST'})
  .validator((data: {eventUid: string; eventTypeId: number | null | 'auto'}) => {
    const {eventUid, eventTypeId} = inputObject(data)
    if (typeof eventUid !== 'string') throw new Error('Invalid input: eventUid')
    if (eventTypeId !== null && eventTypeId !== 'auto' && typeof eventTypeId !== 'number')
      throw new Error('Invalid input: eventTypeId')
    return {eventUid, eventTypeId: eventTypeId as number | null | 'auto'}
  })
  .handler(async ({data}) => {
    const {setEventTypePick} = await import('../../../server/services/event-types')
    return setEventTypePick(data.eventUid, data.eventTypeId)
  })
