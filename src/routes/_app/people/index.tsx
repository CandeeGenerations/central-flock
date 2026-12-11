import {collectionsFor} from '@/lib/collections'
import {groupsQueries} from '@/lib/queries/groups'
import {preloadQuery} from '@/lib/route-loaders'
import {PeoplePage} from '@/pages/people-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/people/')({
  staticData: {pageName: 'Contacts'},
  validateSearch: z.object({
    /** ?add=1 opens the Add Person dialog (the mobile FAB links here). */
    add: z.literal(1).optional().catch(undefined),
  }),
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  // Every person (the People collection the list queries live, Phase 8 pilot), and the groups for
  // the Add Person dialog.
  loader: ({context}) =>
    Promise.all([collectionsFor(context.queryClient).people.preload(), preloadQuery(context, groupsQueries.list())]),
  component: PeoplePage,
})
