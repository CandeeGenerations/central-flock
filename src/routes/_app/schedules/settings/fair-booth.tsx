import {groupsQueries} from '@/lib/queries/groups'
import {preloadQuery} from '@/lib/route-loaders'
import {FairBoothSettingsSection} from '@/pages/schedules-settings/fair-booth-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/fair-booth')({
  staticData: {pageName: 'Document Settings · Fair Booth'},
  loader: ({context}) => preloadQuery(context, groupsQueries.list()),
  component: FairBoothSettingsSection,
})
