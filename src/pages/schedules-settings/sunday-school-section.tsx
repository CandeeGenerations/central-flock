import {PageSpinner} from '@/components/ui/spinner'
import {Link, Outlet} from '@tanstack/react-router'
import {Suspense} from 'react'

// Sunday School holds three unrelated jobs — the defaults a first edition is
// seeded from, the per-year themes, and the 182-row Betty Lukens catalogue.
// Horizontal tabs inside the pane keep each to one job while the rail on the
// left still names the ministry.
const TABS = [
  {to: '/schedules/settings/sunday-school/defaults', label: 'Defaults'},
  {to: '/schedules/settings/sunday-school/themes', label: 'Yearly Themes'},
  {to: '/schedules/settings/sunday-school/lessons', label: 'Lessons'},
] as const

export function SundaySchoolSettingsSection() {
  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b">
        {TABS.map(({to, label}) => (
          <Link
            key={to}
            to={to}
            className="-mb-px border-b-2 px-3 py-2 text-sm transition-colors"
            activeProps={{className: 'border-foreground font-medium'}}
            inactiveProps={{className: 'text-muted-foreground hover:text-foreground border-transparent'}}
          >
            {label}
          </Link>
        ))}
      </div>
      <Suspense fallback={<PageSpinner />}>
        <Outlet />
      </Suspense>
    </div>
  )
}
