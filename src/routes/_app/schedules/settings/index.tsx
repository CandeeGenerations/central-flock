import {createFileRoute, redirect} from '@tanstack/react-router'

// Document Settings opens on its first section.
export const Route = createFileRoute('/_app/schedules/settings/')({
  beforeLoad: () => {
    throw redirect({to: '/schedules/settings/general', replace: true})
  },
})
