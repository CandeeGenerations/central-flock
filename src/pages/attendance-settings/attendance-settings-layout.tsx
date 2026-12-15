import {SectionNav} from '@/components/section-nav'
import {PageSpinner} from '@/components/ui/spinner'
import {attendanceQueries} from '@/lib/queries/attendance'
import {fillAmericaQueries} from '@/lib/queries/fill-america'
import {sundaySchoolStatsQueries} from '@/lib/queries/sunday-school'
import {useQueries} from '@tanstack/react-query'
import {Outlet} from '@tanstack/react-router'
import {Clock, Contact, GraduationCap, Megaphone, Settings} from 'lucide-react'
import {Suspense} from 'react'

// Mirrors Schedule Settings: a left rail of routed sections, so each pane is a
// URL and the command palette can offer "Attendance Settings → Recorders"
// directly. Sections with more than one job add their own top tabs.
const SECTIONS = [
  {to: '/attendance/settings/times', label: 'Service Times', icon: Clock},
  {to: '/attendance/settings/recorders', label: 'Recorders', icon: Contact},
  {to: '/attendance/settings/departments', label: 'Departments', icon: GraduationCap},
  {to: '/attendance/settings/households', label: 'Households', icon: Megaphone},
] as const

export function AttendanceSettingsLayout() {
  // Warm every section's cache here so switching sections never flashes a spinner.
  const ready = useQueries({
    queries: [
      attendanceQueries.serviceTimes(true),
      attendanceQueries.recorders(),
      attendanceQueries.config(),
      sundaySchoolStatsQueries.departments(true),
      fillAmericaQueries.households(true),
    ],
    combine: (results) => results.every((r) => r.data !== undefined || r.isError),
  })
  if (!ready) return <PageSpinner />

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="mb-6 flex items-center gap-3">
        <Settings className="h-6 w-6" />
        <h2 className="text-2xl font-bold">Ministry Stats Settings</h2>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        <SectionNav sections={SECTIONS} />

        <div className="min-w-0 flex-1">
          {/* Sections are lazy chunks; a local boundary keeps the rail mounted while one loads. */}
          <Suspense fallback={<PageSpinner />}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
