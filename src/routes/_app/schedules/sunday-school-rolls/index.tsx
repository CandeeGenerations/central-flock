import {sundaySchoolRollQueries} from '@/lib/queries/sunday-school'
import {preloadQuery} from '@/lib/route-loaders'
import {RollListPage} from '@/pages/sunday-school-roll/roll-list-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/schedules/sunday-school-rolls/')({
  staticData: {pageName: 'Sunday School Rolls'},
  validateSearch: z.object({
    /** ?new=1 opens the New Sunday School Roll dialog (the command palette links here). */
    new: z.literal(1).optional().catch(undefined),
  }),
  loader: ({context}) => preloadQuery(context, sundaySchoolRollQueries.list()),
  component: RollListPage,
})
