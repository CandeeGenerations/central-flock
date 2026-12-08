import {nurseryQueries} from '@/lib/queries/nursery'
import {preloadQuery} from '@/lib/route-loaders'
import {NurseryDefaultsPane} from '@/pages/schedules-settings/nursery-defaults'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/nursery/defaults')({
  loader: ({context}) => preloadQuery(context, nurseryQueries.serviceConfig()),
  component: NurseryDefaultsPane,
})
