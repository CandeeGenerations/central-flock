import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {preloadQuery} from '@/lib/route-loaders'
import {SundaySchoolThemesPane} from '@/pages/schedules-settings/sunday-school-themes'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/sunday-school/themes')({
  staticData: {pageName: 'Document Settings · Yearly Themes'},
  loader: ({context}) => preloadQuery(context, workersNotesQueries.themes()),
  component: SundaySchoolThemesPane,
})
