import {groupsQueries} from '@/lib/queries/groups'
import {peopleQueries} from '@/lib/queries/people'
import {preloadQuery} from '@/lib/route-loaders'
import {PeoplePage, storedPeopleListParams} from '@/pages/people-page'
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
  // The first page of the list as the page will ask for it (its filters are kept in localStorage),
  // and the groups for the Add Person dialog.
  loader: ({context}) =>
    Promise.all([
      preloadQuery(context, peopleQueries.list(storedPeopleListParams())),
      preloadQuery(context, groupsQueries.list()),
    ]),
  component: PeoplePage,
})
