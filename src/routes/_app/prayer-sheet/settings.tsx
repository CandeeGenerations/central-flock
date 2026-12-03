import {createFileRoute, redirect} from '@tanstack/react-router'

// The old Prayer Sheet settings URL; the settings live under Schedules settings now.
export const Route = createFileRoute('/_app/prayer-sheet/settings')({
  beforeLoad: () => {
    // By href: Schedules settings may not be a file route yet (it is still in the catch-all).
    throw redirect({href: '/schedules/settings/prayer-sheet', replace: true})
  },
})
