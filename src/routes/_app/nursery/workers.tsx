import {createFileRoute, redirect} from '@tanstack/react-router'

// The worker roster moved into Document Settings; old links and bookmarks land there.
export const Route = createFileRoute('/_app/nursery/workers')({
  staticData: {pageName: 'Nursery Workers'},
  beforeLoad: () => {
    throw redirect({to: '/schedules/settings/nursery/workers', replace: true})
  },
})
