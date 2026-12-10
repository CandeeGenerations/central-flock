import {createFileRoute, redirect} from '@tanstack/react-router'

// The old Prayer Sheet settings URL; the settings live under Schedules settings now.
export const Route = createFileRoute('/_app/prayer-sheet/settings')({
  staticData: {pageName: 'Prayer Sheet Settings'},
  beforeLoad: () => {
    throw redirect({to: '/schedules/settings/prayer-sheet', replace: true})
  },
})
