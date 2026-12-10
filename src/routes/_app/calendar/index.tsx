import {settingsQueries} from '@/lib/queries/settings'
import {preloadQuery} from '@/lib/route-loaders'
import {CalendarPage} from '@/pages/calendar-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/calendar/')({
  staticData: {pageName: 'Upcoming Events'},
  // The settings name the church calendars; the events query waits on them.
  loader: ({context}) => preloadQuery(context, settingsQueries.all()),
  component: CalendarPage,
})
