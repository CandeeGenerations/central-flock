import {GeneralSettingsSection} from '@/pages/settings/general-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/settings/general')({
  codeSplitGroupings: [],
  component: GeneralSettingsSection,
})
