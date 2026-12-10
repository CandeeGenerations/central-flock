import {createFileRoute, redirect} from '@tanstack/react-router'

// Workers’ Notes settings open on their first tab.
export const Route = createFileRoute('/_app/schedules/settings/sunday-school/')({
  staticData: {pageName: 'Document Settings · Workers’ Notes'},
  beforeLoad: () => {
    throw redirect({to: '/schedules/settings/sunday-school/defaults', replace: true})
  },
})
