import {schedulesQueries} from '@/lib/queries/schedules'
import {sundaySchoolRollQueries} from '@/lib/queries/sunday-school'
import {preloadQuery} from '@/lib/route-loaders'
import {RollViewPage} from '@/pages/sunday-school-roll/roll-view-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/sunday-school-rolls/$id')({
  staticData: {pageName: 'Sunday School Roll'},
  // The roll and the settings its sheets print with.
  loader: ({context, params}) =>
    Promise.all([
      preloadQuery(context, sundaySchoolRollQueries.detail(params.id)),
      preloadQuery(context, schedulesQueries.settings()),
    ]),
  component: RollViewPage,
})
