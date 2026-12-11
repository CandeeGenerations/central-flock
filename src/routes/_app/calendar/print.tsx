import {calendarQueries} from '@/lib/queries/calendar'
import {preloadQuery} from '@/lib/route-loaders'
import {CalendarPrintPage} from '@/pages/calendar-print-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/calendar/print')({
  staticData: {pageName: 'Calendar Print'},
  validateSearch: z.object({
    /** ?month=YYYY-MM (from the command palette) picks the month shown on arrival; the page checks it. */
    month: z.string().optional().catch(undefined),
    /** ?yearCopy=1 opens Copy Calendar Year on arrival. */
    yearCopy: z.literal(1).optional().catch(undefined),
  }),
  // The month the page opens on. Only on arrival: the page drops ?month= once it has read it, and
  // that shouldn't load this month as well (no loaderDeps, so that is a 'stay', not a new match).
  loader: ({context, location, cause}) => {
    if (cause === 'stay') return
    const {month: linkedMonth} = location.search as {month?: unknown}
    const linked = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(typeof linkedMonth === 'string' ? linkedMonth : '')
    const today = new Date()
    const year = linked ? Number(linked[1]) : today.getFullYear()
    const month = linked ? Number(linked[2]) : today.getMonth() + 1
    return preloadQuery(context, calendarQueries.printPage(year, month))
  },
  component: CalendarPrintPage,
})
