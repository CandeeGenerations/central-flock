import {RecordersSection} from '@/pages/attendance-settings/recorders-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/attendance/settings/recorders')({
  staticData: {pageName: 'Ministry Stats Settings · Recorders'},
  component: RecordersSection,
})
