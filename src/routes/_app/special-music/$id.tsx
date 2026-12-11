import {schedulesQueries} from '@/lib/queries/schedules'
import {preloadQuery} from '@/lib/route-loaders'
import {SpecialMusicScheduleViewPage} from '@/pages/special-music/special-music-schedule-view-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/special-music/$id')({
  staticData: {pageName: 'Special Music Schedule'},
  // The schedule's cells and the settings its preview prints with.
  loader: ({context, params}) =>
    Promise.all([
      preloadQuery(context, schedulesQueries.cells(params.id)),
      preloadQuery(context, schedulesQueries.settings()),
    ]),
  component: SpecialMusicScheduleViewPage,
})
