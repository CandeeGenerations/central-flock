import {DevotionsSettingsSection} from '@/pages/settings/devotions-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/settings/devotions')({
  codeSplitGroupings: [],
  component: DevotionsSettingsSection,
})
