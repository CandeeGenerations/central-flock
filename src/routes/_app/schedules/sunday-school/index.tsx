import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {preloadQuery} from '@/lib/route-loaders'
import {WorkersNotesListPage} from '@/pages/sunday-school/workers-notes-list-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/schedules/sunday-school/')({
  staticData: {pageName: 'Workers’ Notes'},
  validateSearch: z.object({
    /** ?new=1 opens New Edition on arrival (the command palette's "New Workers' Notes Edition"). */
    new: z.literal(1).optional().catch(undefined),
  }),
  loader: ({context}) => preloadQuery(context, workersNotesQueries.list()),
  component: WorkersNotesListPage,
})
