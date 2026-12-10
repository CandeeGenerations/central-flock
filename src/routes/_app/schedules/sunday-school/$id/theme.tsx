import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {preloadQuery} from '@/lib/route-loaders'
import {WorkersNotesThemePage} from '@/pages/sunday-school/workers-notes-theme-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/sunday-school/$id/theme')({
  staticData: {pageName: 'Workers’ Notes · Theme'},
  loader: ({context, params}) => preloadQuery(context, workersNotesQueries.detail(params.id)),
  component: WorkersNotesThemePage,
})
