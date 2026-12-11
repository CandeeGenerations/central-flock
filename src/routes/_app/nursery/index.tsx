import {nurseryQueries} from '@/lib/queries/nursery'
import {preloadQuery} from '@/lib/route-loaders'
import {NurserySchedulesPage} from '@/pages/nursery/nursery-schedules-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/nursery/')({
  staticData: {pageName: 'Nursery'},
  validateSearch: z.object({
    /** ?new=1 opens the Generate Schedule dialog (the command palette links here). */
    new: z.literal(1).optional().catch(undefined),
  }),
  loader: ({context}) => preloadQuery(context, nurseryQueries.schedules()),
  component: NurserySchedulesPage,
})
