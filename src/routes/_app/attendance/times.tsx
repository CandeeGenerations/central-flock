import {createFileRoute, redirect} from '@tanstack/react-router'

// The old Service Times URL, from before the settings layout.
export const Route = createFileRoute('/_app/attendance/times')({
  staticData: {pageName: 'Service Times'},
  beforeLoad: () => {
    throw redirect({to: '/attendance/settings/times', replace: true})
  },
})
