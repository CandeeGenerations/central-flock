import {queryKeys} from '@/lib/query-keys'
import {calendarProvider} from '@/lib/search/providers/calendar'
import {describe, expect, it} from 'vitest'

import {calendarQueries} from './calendar'

const startsWith = (key: readonly unknown[], prefix: readonly unknown[]) =>
  expect(key.slice(0, prefix.length)).toEqual([...prefix])

describe('calendarQueries', () => {
  it('keep the calendar events key the page used before the factories', () => {
    expect(calendarQueries.events(90).queryKey).toEqual(['calendar-events', 90])
  })

  it('keep the page and the palette index under calendarEvents(), which a sync invalidates', () => {
    startsWith(calendarQueries.events(90).queryKey, queryKeys.calendarEvents())
    startsWith(calendarProvider.queryKey, queryKeys.calendarEvents())
    // The palette stores the events only, so it must not share the page's entry.
    expect(calendarProvider.queryKey).not.toEqual(calendarQueries.events(365).queryKey)
  })

  it('keep every month and year-copy preview under the prefixes invalidateCalendarPrint uses', () => {
    expect(calendarQueries.printPage(2026, 12).queryKey).toEqual(['calendarPrintPage', 2026, 12])
    startsWith(calendarQueries.printPage(2026, 12).queryKey, queryKeys.calendarPrintPage())
    startsWith(calendarQueries.printYearCopyPreview(2026, 2027).queryKey, queryKeys.calendarPrintYearCopyPreview())
  })
})
