import {createFileRoute, redirect} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/attendance/settings/')({
  beforeLoad: () => {
    throw redirect({to: '/attendance/settings/times', replace: true})
  },
})
