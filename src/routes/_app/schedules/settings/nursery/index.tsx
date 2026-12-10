import {createFileRoute, redirect} from '@tanstack/react-router'

// Nursery settings open on their first tab.
export const Route = createFileRoute('/_app/schedules/settings/nursery/')({
  staticData: {pageName: 'Document Settings · Nursery'},
  beforeLoad: () => {
    throw redirect({to: '/schedules/settings/nursery/defaults', replace: true})
  },
})
