import {readPersistedState} from '@/hooks/use-persisted-state'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {preloadQuery} from '@/lib/route-loaders'
import {RsvpListPage} from '@/pages/rsvp/rsvp-list-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/rsvp/')({
  staticData: {pageName: 'RSVPs'},
  validateSearch: z.object({
    /** ?new=1 opens the New RSVP List dialog (the Cmd+K "New RSVP List" action links here). */
    new: z.literal(1).optional().catch(undefined),
  }),
  // The lists as the page will ask for them (its Upcoming/All filter is kept in localStorage).
  loader: ({context}) => preloadQuery(context, rsvpQueries.lists(readPersistedState('rsvp.showPast', false))),
  component: RsvpListPage,
})
