import {GeneralSettingsSection} from '@/pages/schedules-settings/general-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/general')({
  staticData: {pageName: 'Document Settings · General'},
  component: GeneralSettingsSection,
})
