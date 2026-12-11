import {schedulesQueries} from '@/lib/queries/schedules'
import {preloadQuery} from '@/lib/route-loaders'
import {FairBoothDayPage} from '@/pages/fair-booth/fair-booth-day-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/fair-booth/$id/day/$date')({
  staticData: {pageName: 'Fair Booth Day'},
  loader: ({context, params}) => preloadQuery(context, schedulesQueries.fairBooth(params.id)),
  component: FairBoothDayPage,
})
