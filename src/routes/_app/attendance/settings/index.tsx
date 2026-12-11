import {createFileRoute, redirect} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/attendance/settings/')({
  staticData: {pageName: 'Ministry Stats Settings'},
  beforeLoad: () => {
    throw redirect({to: '/attendance/settings/times', replace: true})
  },
})
