import {SectionNav} from '@/components/section-nav'
import {PageSpinner} from '@/components/ui/spinner'
import {settingsQueries} from '@/lib/queries/settings'
import {useQuery} from '@tanstack/react-query'
import {Outlet} from '@tanstack/react-router'
import {BookOpen, Calendar, KeyRound, MessageSquare, Plug, Settings, SlidersHorizontal} from 'lucide-react'
import {Suspense} from 'react'

// A left rail of routed sections, as in Document Settings: each pane is a URL, so sections are
// deep-linkable, the back button walks them, and the command palette can open one directly.
export const SETTINGS_SECTIONS = [
  {to: '/settings/general', label: 'General', icon: SlidersHorizontal},
  {to: '/settings/sign-in', label: 'Sign-in', icon: KeyRound},
  {to: '/settings/messaging', label: 'Messaging', icon: MessageSquare},
  {to: '/settings/devotions', label: 'Devotions', icon: BookOpen},
  {to: '/settings/calendar', label: 'Calendar', icon: Calendar},
  {to: '/settings/connections', label: 'Connections', icon: Plug},
] as const

export function SettingsLayout() {
  // Warm the cache here so every section child skips its own spinner on first mount.
  const {data: settings} = useQuery(settingsQueries.all())
  if (!settings) return <PageSpinner />

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="mb-6 flex items-center gap-3">
        <Settings className="h-6 w-6" />
        <h1 className="text-2xl font-bold">Settings</h1>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        <SectionNav sections={SETTINGS_SECTIONS} />

        <div className="min-w-0 max-w-2xl flex-1">
          <Suspense fallback={<PageSpinner />}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
