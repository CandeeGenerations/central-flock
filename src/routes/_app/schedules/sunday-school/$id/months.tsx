import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {preloadQuery} from '@/lib/route-loaders'
import {WorkersNotesMonthsPage} from '@/pages/sunday-school/workers-notes-months-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/sunday-school/$id/months')({
  staticData: {pageName: 'Workers’ Notes · Months'},
  loader: ({context, params}) => preloadQuery(context, workersNotesQueries.detail(params.id)),
  component: WorkersNotesMonthsPage,
})
