import {type CalendarEvent, fetchCalendarEvents} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import type {SearchProvider} from '@/lib/search/registry'
import {Calendar} from 'lucide-react'

const CALENDAR_LOOKAHEAD_DAYS = 365

// The server's 400 when no church calendars are selected (server/services/calendar-events.ts).
// The Calendar page shows its own empty state for it; search has no events to offer.
const NO_CALENDARS = 'No calendars configured'

export const calendarProvider: SearchProvider<CalendarEvent> = {
  id: 'calendar',
  label: 'Calendar Events',
  icon: Calendar,
  priority: 50,
  // Under queryKeys.calendarEvents(), so a calendar sync refreshes it. Stores the events only, so
  // it can't share the page's entry (which holds the whole response).
  queryKey: queryKeys.calendarEventsSearchIndex(CALENDAR_LOOKAHEAD_DAYS),
  // Returns no events, rather than failing, when no calendars are selected: a failed load is
  // reported to Sentry (src/lib/query-client.ts), and every PR environment's seed data selects none.
  fetch: async () => {
    try {
      return (await fetchCalendarEvents(CALENDAR_LOOKAHEAD_DAYS)).events
    } catch (e) {
      if (e instanceof Error && e.message.startsWith(NO_CALENDARS)) return []
      throw e
    }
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
