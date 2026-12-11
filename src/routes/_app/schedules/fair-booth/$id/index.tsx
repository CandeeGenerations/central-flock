import {schedulesQueries} from '@/lib/queries/schedules'
import {preloadQuery} from '@/lib/route-loaders'
import {FairBoothSchedulePage} from '@/pages/fair-booth/fair-booth-schedule-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/fair-booth/$id/')({
  staticData: {pageName: 'Fair Booth'},
  // The fair and the settings its grid prints with.
  loader: ({context, params}) =>
    Promise.all([
      preloadQuery(context, schedulesQueries.fairBooth(params.id)),
      preloadQuery(context, schedulesQueries.settings()),
    ]),
  component: FairBoothSchedulePage,
})
