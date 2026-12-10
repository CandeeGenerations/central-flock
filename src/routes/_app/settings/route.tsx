import {settingsQueries} from '@/lib/queries/settings'
import {preloadQuery} from '@/lib/route-loaders'
import {SettingsLayout} from '@/pages/settings/settings-layout'
import {createFileRoute} from '@tanstack/react-router'

// Settings: a rail of sections, each its own child route, laid out like Document Settings.
export const Route = createFileRoute('/_app/settings')({
  staticData: {pageName: 'Settings'},
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  // The layout waits for the settings every section reads.
  loader: ({context}) => preloadQuery(context, settingsQueries.all()),
  component: SettingsLayout,
})
