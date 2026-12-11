import {collectionsFor} from '@/lib/collections'
import {GroupsPage} from '@/pages/groups-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/groups/')({
  staticData: {pageName: 'Groups'},
  validateSearch: z.object({
    /** ?add=1 opens the Create Group dialog (the mobile FAB links here). */
    add: z.literal(1).optional().catch(undefined),
  }),
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  // The Groups collection the page queries live (Phase 8 pilot).
  loader: ({context}) => collectionsFor(context.queryClient).groups.preload(),
  component: GroupsPage,
})
