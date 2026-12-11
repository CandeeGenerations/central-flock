import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {preloadQuery} from '@/lib/route-loaders'
import {WorkersNotesLessonsPage} from '@/pages/sunday-school/workers-notes-lessons-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/sunday-school/$id/lessons')({
  staticData: {pageName: 'Workers’ Notes · Lessons'},
  // The page waits for the edition and the lesson stories before it draws.
  loader: ({context, params}) =>
    Promise.all([
      preloadQuery(context, workersNotesQueries.detail(params.id)),
      preloadQuery(context, workersNotesQueries.stories()),
    ]),
  component: WorkersNotesLessonsPage,
})
