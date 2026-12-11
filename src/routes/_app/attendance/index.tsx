import {attendanceQueries} from '@/lib/queries/attendance'
import {preloadQuery} from '@/lib/route-loaders'
import {AttendanceDashboardPage} from '@/pages/attendance/attendance-dashboard-page'
import {createFileRoute} from '@tanstack/react-router'

const pad2 = (n: number) => String(n).padStart(2, '0')

export const Route = createFileRoute('/_app/attendance/')({
  staticData: {pageName: 'Main Services'},
  // The service-time filter, the summary tiles and the chart as the page opens: every service time,
  // attendance, from 1 January to today (the page's defaults).
  loader: ({context}) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
    return Promise.all([
      preloadQuery(context, attendanceQueries.serviceTimes(true)),
      preloadQuery(context, attendanceQueries.summary('all')),
      preloadQuery(context, attendanceQueries.series('attendance', 'all', `${d.getFullYear()}-01-01`, today)),
    ])
  },
  component: AttendanceDashboardPage,
})
