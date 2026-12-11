import {readPersistedState} from '@/hooks/use-persisted-state'
import {sermonsQueries} from '@/lib/queries/sermons'
import {preloadQuery} from '@/lib/route-loaders'
import {SermonsPage} from '@/pages/sermons/sermons-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/sermons/social/')({
  staticData: {pageName: 'Social Content'},
  // The page of sermons as the page will ask for it (its search box and page are kept in localStorage;
  // 25 a page, as PAGE_SIZE in the page). Not imported from the page, which would pull it out of its
  // lazy chunk.
  loader: ({context}) =>
    preloadQuery(
      context,
      sermonsQueries.list({
        q: readPersistedState('sermons.q', '') || undefined,
        page: readPersistedState('sermons.page', 1),
        pageSize: 25,
      }),
    ),
  component: SermonsPage,
})
