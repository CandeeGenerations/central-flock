import {MessagingSettingsSection} from '@/pages/settings/messaging-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/settings/messaging')({
  codeSplitGroupings: [],
  component: MessagingSettingsSection,
})
