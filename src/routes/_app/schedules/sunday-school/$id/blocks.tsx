import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {preloadQuery} from '@/lib/route-loaders'
import {WorkersNotesBlocksPage} from '@/pages/sunday-school/workers-notes-blocks-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/sunday-school/$id/blocks')({
  staticData: {pageName: 'Workers’ Notes · Notes Blocks'},
  loader: ({context, params}) => preloadQuery(context, workersNotesQueries.detail(params.id)),
  component: WorkersNotesBlocksPage,
})
