import {readPersistedState} from '@/hooks/use-persisted-state'
import {quotesQueries} from '@/lib/queries/quotes'
import {preloadQuery} from '@/lib/route-loaders'
import {QuotesPage} from '@/pages/sermons/quotes-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/sermons/quotes/')({
  staticData: {pageName: 'Quotes'},
  validateSearch: z.object({
    /** ?new=1 opens the Add Quote dialog (the Cmd+K "New Quote" action links here). */
    new: z.literal(1).optional().catch(undefined),
  }),
  // The page of quotes as the page will ask for it: no filters, its page, size and sort kept in localStorage.
  loader: ({context}) =>
    preloadQuery(
      context,
      quotesQueries.list({
        page: readPersistedState('quotes.page', 1),
        pageSize: readPersistedState<number>('quotes.size', 20),
        sort: readPersistedState<'capturedAt' | 'createdAt'>('quotes.sort', 'capturedAt'),
        dir: readPersistedState<'asc' | 'desc'>('quotes.dir', 'desc'),
      }),
    ),
  component: QuotesPage,
})
