import {readPersistedState} from '@/hooks/use-persisted-state'
import {quotesQueries} from '@/lib/queries/quotes'
import {preloadQuery} from '@/lib/route-loaders'
import {QuoteSearchesPage} from '@/pages/sermons/quote-searches-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/sermons/searches/')({
  staticData: {pageName: 'Quote Searches'},
  // The page of searches as the page will ask for it (its search box and page are kept in localStorage).
  loader: ({context}) =>
    preloadQuery(
      context,
      quotesQueries.searches({
        q: readPersistedState('qsearches.q', '') || undefined,
        page: readPersistedState('qsearches.page', 1),
        pageSize: readPersistedState<number>('qsearches.size', 20),
      }),
    ),
  component: QuoteSearchesPage,
})
