import {groupsQueries} from '@/lib/queries/groups'
import {preloadQuery} from '@/lib/route-loaders'
import {SpecialMusicSettingsSection} from '@/pages/schedules-settings/special-music-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/special-music')({
  staticData: {pageName: 'Document Settings · Special Music'},
  loader: ({context}) => preloadQuery(context, groupsQueries.list()),
  component: SpecialMusicSettingsSection,
})
