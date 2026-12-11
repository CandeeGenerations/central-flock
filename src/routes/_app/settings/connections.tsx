import {connectionReturnSearch} from '@/lib/connection-return-search'
import {ConnectionsSettingsSection} from '@/pages/settings/connections-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/settings/connections')({
  staticData: {pageName: 'Settings · Connections'},
  validateSearch: connectionReturnSearch,
  codeSplitGroupings: [],
  component: ConnectionsSettingsSection,
})
