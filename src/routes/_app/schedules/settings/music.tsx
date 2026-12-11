import {MusicScheduleSettingsSection} from '@/pages/schedules-settings/music-schedule-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/music')({
  staticData: {pageName: 'Document Settings · Music Schedule'},
  component: MusicScheduleSettingsSection,
})
