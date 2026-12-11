import {schedulesQueries} from '@/lib/queries/schedules'
import {preloadQuery} from '@/lib/route-loaders'
import {FairBoothSchedulesPage} from '@/pages/fair-booth/fair-booth-schedules-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/schedules/fair-booth/')({
  staticData: {pageName: 'Fair Booth'},
  validateSearch: z.object({
    /** ?new=1 opens the New Fair Booth Schedule dialog (the command palette links here). */
    new: z.literal(1).optional().catch(undefined),
  }),
  loader: ({context}) => preloadQuery(context, schedulesQueries.fairBoothList()),
  component: FairBoothSchedulesPage,
})
