import {createFileRoute, redirect} from '@tanstack/react-router'

// Document Settings opens on its first section.
export const Route = createFileRoute('/_app/schedules/settings/')({
  staticData: {pageName: 'Document Settings'},
  beforeLoad: () => {
    throw redirect({to: '/schedules/settings/general', replace: true})
  },
})
