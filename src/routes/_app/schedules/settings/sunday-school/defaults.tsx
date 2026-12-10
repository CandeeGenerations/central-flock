import {SundaySchoolDefaultsPane} from '@/pages/schedules-settings/sunday-school-defaults'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/sunday-school/defaults')({
  staticData: {pageName: 'Document Settings · Workers’ Notes Defaults'},
  component: SundaySchoolDefaultsPane,
})
