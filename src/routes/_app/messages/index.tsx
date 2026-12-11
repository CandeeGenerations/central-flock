import {draftsQueries} from '@/lib/queries/drafts'
import {messagesQueries} from '@/lib/queries/messages'
import {preloadQuery} from '@/lib/route-loaders'
import {MessageHistoryPage} from '@/pages/message-history-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/messages/')({
  staticData: {pageName: 'Messages'},
  validateSearch: z.object({
    /** The open tab; none (or anything else) is Sent. */
    tab: z.enum(['scheduled', 'drafts', 'upcoming']).optional().catch(undefined),
  }),
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  // Sent and Scheduled are filters of one list; the page fetches the drafts list with it.
  loader: ({context}) =>
    Promise.all([preloadQuery(context, messagesQueries.list()), preloadQuery(context, draftsQueries.list())]),
  component: MessageHistoryPage,
})
