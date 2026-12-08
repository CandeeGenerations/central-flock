import {fetchCalendarEvents} from '@/lib/api'
import {beforeEach, describe, expect, it, vi} from 'vitest'

import {calendarProvider} from './calendar'

vi.mock('@/lib/api', () => ({fetchCalendarEvents: vi.fn()}))
const fetchEvents = vi.mocked(fetchCalendarEvents)

describe('calendarProvider.fetch', () => {
  beforeEach(() => {
    fetchEvents.mockReset()
  })

  it('returns no events when no calendars are selected, instead of failing', async () => {
    fetchEvents.mockRejectedValue(
      new Error('No calendars configured. Select calendars in Settings → Church Calendars.'),
    )
    await expect(calendarProvider.fetch()).resolves.toEqual([])
  })

  it('still fails on any other error, so it reaches Sentry', async () => {
    fetchEvents.mockRejectedValue(new Error('Server unreachable'))
    await expect(calendarProvider.fetch()).rejects.toThrow('Server unreachable')
  })
})
