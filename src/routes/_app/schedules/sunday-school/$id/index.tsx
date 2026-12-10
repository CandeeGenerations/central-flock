import {schedulesQueries} from '@/lib/queries/schedules'
import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {preloadQuery} from '@/lib/route-loaders'
import {WorkersNotesViewPage} from '@/pages/sunday-school/workers-notes-view-page'
import {createFileRoute} from '@tanstack/react-router'

// An index route, not $id.tsx: theme, blocks, months and lessons are sibling pages, not rendered
// inside the edition.
export const Route = createFileRoute('/_app/schedules/sunday-school/$id/')({
  staticData: {pageName: 'Workers’ Notes'},
  // The edition and the schedules settings its sheets are drawn with.
  loader: ({context, params}) =>
    Promise.all([
      preloadQuery(context, workersNotesQueries.detail(params.id)),
      preloadQuery(context, schedulesQueries.settings()),
    ]),
  component: WorkersNotesViewPage,
})
