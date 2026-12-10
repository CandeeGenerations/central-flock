import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {preloadQuery} from '@/lib/route-loaders'
import {SundaySchoolLessonsPane} from '@/pages/schedules-settings/sunday-school-lessons'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/sunday-school/lessons')({
  staticData: {pageName: 'Document Settings · Lessons'},
  loader: ({context}) => preloadQuery(context, workersNotesQueries.stories()),
  component: SundaySchoolLessonsPane,
})
