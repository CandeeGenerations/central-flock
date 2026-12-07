import {schedulesQueries} from '@/lib/queries/schedules'
import {preloadQuery} from '@/lib/route-loaders'
import {SchedulesSettingsLayout} from '@/pages/schedules-settings/schedules-settings-layout'
import {createFileRoute} from '@tanstack/react-router'

// Document Settings: a rail of sections, each its own child route.
export const Route = createFileRoute('/_app/schedules/settings')({
  // The layout waits for the settings every section reads.
  loader: ({context}) => preloadQuery(context, schedulesQueries.settings()),
  component: SchedulesSettingsLayout,
})
