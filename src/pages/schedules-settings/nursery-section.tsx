import {PageSpinner} from '@/components/ui/spinner'
import {Link, Outlet} from '@tanstack/react-router'
import {Suspense} from 'react'

// Nursery settings carry two unrelated jobs — the print defaults plus service
// worker counts, and the worker roster itself. Horizontal tabs inside the pane
// keep each to one job, mirroring Workers’ Notes.
const TABS = [
  {to: '/schedules/settings/nursery/defaults', label: 'Defaults'},
  {to: '/schedules/settings/nursery/workers', label: 'Workers'},
] as const

export function NurserySettingsSection() {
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
