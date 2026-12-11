import {attendanceQueries} from '@/lib/queries/attendance'
import {fillAmericaQueries} from '@/lib/queries/fill-america'
import {sundaySchoolStatsQueries} from '@/lib/queries/sunday-school'
import {preloadQuery} from '@/lib/route-loaders'
import {AttendanceSettingsLayout} from '@/pages/attendance-settings/attendance-settings-layout'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/attendance/settings')({
  staticData: {pageName: 'Ministry Stats Settings'},
  // The layout waits for every section's data before it renders (so switching sections never
  // flashes a spinner); load the same set here.
  loader: ({context}) =>
    Promise.all([
      preloadQuery(context, attendanceQueries.serviceTimes(true)),
      preloadQuery(context, attendanceQueries.recorders()),
      preloadQuery(context, attendanceQueries.config()),
      preloadQuery(context, sundaySchoolStatsQueries.departments(true)),
      preloadQuery(context, fillAmericaQueries.households(true)),
    ]),
  component: AttendanceSettingsLayout,
})
