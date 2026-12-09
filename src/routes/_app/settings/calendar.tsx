import {CalendarSettingsSection} from '@/pages/settings/calendar-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/settings/calendar')({
  codeSplitGroupings: [],
  component: CalendarSettingsSection,
})
