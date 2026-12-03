import {NurserySettingsSection} from '@/pages/schedules-settings/nursery-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/nursery')({
  component: NurserySettingsSection,
})
