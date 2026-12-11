import {eventsStoryQueries} from '@/lib/queries/events-story'
import {preloadQuery} from '@/lib/route-loaders'
import {EventsStoryPage} from '@/pages/events-story-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/calendar/events-story')({
  staticData: {pageName: 'Events Story'},
  // New Story state lives in the URL so a refresh lands back on the same step.
  validateSearch: z.object({
    /** ?new=1: composing a new Story. */
    new: z.literal(1).optional().catch(undefined),
    /** ?week=YYYY-MM-DD: the week picked for it. */
    week: z.string().optional().catch(undefined),
  }),
  // The open run decides what the page shows first.
  loader: ({context}) => preloadQuery(context, eventsStoryQueries.openRun()),
  component: EventsStoryPage,
})
