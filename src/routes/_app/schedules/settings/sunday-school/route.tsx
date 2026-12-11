import {SundaySchoolSettingsSection} from '@/pages/schedules-settings/sunday-school-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/sunday-school')({
  staticData: {pageName: 'Document Settings · Workers’ Notes'},
  component: SundaySchoolSettingsSection,
})
