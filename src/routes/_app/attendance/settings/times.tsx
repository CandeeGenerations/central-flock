import {ServiceTimesSection} from '@/pages/attendance-settings/service-times-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/attendance/settings/times')({
  staticData: {pageName: 'Ministry Stats Settings · Service Times'},
  component: ServiceTimesSection,
})
