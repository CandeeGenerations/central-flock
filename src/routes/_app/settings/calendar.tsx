import {CalendarSettingsSection} from '@/pages/settings/calendar-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/settings/calendar')({
  staticData: {pageName: 'Settings · Calendar'},
  codeSplitGroupings: [],
  component: CalendarSettingsSection,
})
