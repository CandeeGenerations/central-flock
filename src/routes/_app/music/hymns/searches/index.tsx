import {readPersistedState} from '@/hooks/use-persisted-state'
import {hymnsQueries} from '@/lib/queries/hymns'
import {preloadQuery} from '@/lib/route-loaders'
import {HymnSearchesPage} from '@/pages/music/hymn-searches-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/music/hymns/searches/')({
  staticData: {pageName: 'Song Services'},
  // The page of song services as the page will ask for it (its search box and page are kept in localStorage).
  loader: ({context}) =>
    preloadQuery(
      context,
      hymnsQueries.searches({
        q: readPersistedState('hymns.searches.q', '') || undefined,
        page: readPersistedState('hymns.searches.page', 1),
        pageSize: readPersistedState<number>('hymns.searches.size', 20),
      }),
    ),
  component: HymnSearchesPage,
})
