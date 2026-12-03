import {PageSpinner} from '@/components/ui/spinner'
import {schedulesQueries} from '@/lib/queries/schedules'
import {useQuery} from '@tanstack/react-query'
import {Link, Outlet} from '@tanstack/react-router'
import {Baby, ClipboardList, GraduationCap, HandHeart, ListMusic, Music, Settings, Tent} from 'lucide-react'
import {Suspense} from 'react'

// A left rail of routed sections. Each pane is a URL, so sections are
// deep-linkable and the back button walks them — which also lets the command
// palette offer "Settings → Sunday School" directly.
const SECTIONS = [
  {to: '/schedules/settings/general', label: 'General', icon: Settings},
  {to: '/schedules/settings/music', label: 'Music Schedule', icon: ListMusic},
  {to: '/schedules/settings/prayer-sheet', label: 'Prayer Sheet', icon: HandHeart},
  {to: '/schedules/settings/nursery', label: 'Nursery', icon: Baby},
  {to: '/schedules/settings/special-music', label: 'Special Music', icon: Music},
  {to: '/schedules/settings/sunday-school', label: 'Workers’ Notes', icon: GraduationCap},
  {to: '/schedules/settings/sunday-school-roll', label: 'Sunday School Roll', icon: ClipboardList},
  {to: '/schedules/settings/fair-booth', label: 'Fair Booth', icon: Tent},
] as const

export function SchedulesSettingsLayout() {
  // Warm the cache here so every section child skips its own spinner on first mount.
  const {data: settings} = useQuery(schedulesQueries.settings())
  if (!settings) return <PageSpinner />

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="mb-6 flex items-center gap-3">
        <Settings className="h-6 w-6" />
        <h2 className="text-2xl font-bold">Document Settings</h2>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        <nav className="flex shrink-0 gap-1 overflow-x-auto lg:w-52 lg:flex-col lg:overflow-visible">
          {SECTIONS.map(({to, label, icon: Icon}) => (
            <Link
              key={to}
              to={to}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap transition-colors"
              activeProps={{className: 'bg-muted font-medium'}}
              inactiveProps={{className: 'text-muted-foreground hover:bg-muted/50'}}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>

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
