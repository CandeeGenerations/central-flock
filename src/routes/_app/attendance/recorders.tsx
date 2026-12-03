import {createFileRoute, redirect} from '@tanstack/react-router'

// The old Recorders URL, from before the settings layout.
export const Route = createFileRoute('/_app/attendance/recorders')({
  beforeLoad: () => {
    throw redirect({to: '/attendance/settings/recorders', replace: true})
  },
})
