import {nurseryQueries} from '@/lib/queries/nursery'
import {preloadQuery} from '@/lib/route-loaders'
import {NurseryWorkersPane} from '@/pages/schedules-settings/nursery-workers'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/nursery/workers')({
  staticData: {pageName: 'Document Settings · Nursery Workers'},
  loader: ({context}) =>
    Promise.all([
      preloadQuery(context, nurseryQueries.workers()),
      preloadQuery(context, nurseryQueries.serviceConfig()),
    ]),
  component: NurseryWorkersPane,
})
