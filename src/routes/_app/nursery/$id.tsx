import {nurseryQueries} from '@/lib/queries/nursery'
import {schedulesQueries} from '@/lib/queries/schedules'
import {preloadQuery} from '@/lib/route-loaders'
import {NurseryScheduleViewPage} from '@/pages/nursery/nursery-schedule-view-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/nursery/$id')({
  staticData: {pageName: 'Nursery Schedule'},
  // The schedule and the settings its preview prints with.
  loader: ({context, params}) =>
    Promise.all([
      preloadQuery(context, nurseryQueries.schedule(params.id)),
      preloadQuery(context, schedulesQueries.settings()),
    ]),
  component: NurseryScheduleViewPage,
})
