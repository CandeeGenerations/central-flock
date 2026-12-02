import {type CalendarEvent, fetchCalendarEvents} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import type {SearchProvider} from '@/lib/search/registry'
import {Calendar} from 'lucide-react'

const CALENDAR_LOOKAHEAD_DAYS = 365

export const calendarProvider: SearchProvider<CalendarEvent> = {
  id: 'calendar',
  label: 'Calendar Events',
  icon: Calendar,
  priority: 50,
  // Under queryKeys.calendarEvents(), so a calendar sync refreshes it. Stores the events only, so
  // it can't share the page's entry (which holds the whole response).
  queryKey: queryKeys.calendarEventsSearchIndex(CALENDAR_LOOKAHEAD_DAYS),
  fetch: async () => {
    const res = await fetchCalendarEvents(CALENDAR_LOOKAHEAD_DAYS)
    return res.events
  },
  toItems: (rows) =>
    rows.map((e) => ({
      id: `calendar-${e.id}`,
      label: e.title,
      subtitle: [new Date(e.startDate).toLocaleDateString(), e.location, e.calendarName].filter(Boolean).join(' · '),
      group: 'Calendar',
      icon: Calendar,
      keywords: [e.title, e.location ?? '', e.calendarName],
      action: ({navigate, close}) => {
        navigate('/calendar')
        close()
      },
    })),
}
