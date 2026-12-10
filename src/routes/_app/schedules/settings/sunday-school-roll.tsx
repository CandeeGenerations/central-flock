import {SundaySchoolRollSettingsSection} from '@/pages/schedules-settings/sunday-school-roll-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/sunday-school-roll')({
  staticData: {pageName: 'Document Settings · Sunday School Roll'},
  component: SundaySchoolRollSettingsSection,
})
