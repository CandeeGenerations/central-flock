import {createFileRoute, redirect} from '@tanstack/react-router'

// Nursery settings moved into Document Settings; old links and bookmarks land there.
export const Route = createFileRoute('/_app/nursery/settings')({
  staticData: {pageName: 'Nursery Settings'},
  beforeLoad: () => {
    throw redirect({to: '/schedules/settings', replace: true})
  },
})
