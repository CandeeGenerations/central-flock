import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionListPage} from '@/pages/devotions/devotion-list-page'
import {storedDevotionListFilters} from '@/pages/devotions/stored-list-params'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/')({
  staticData: {pageName: 'Devotions'},
  // The table's first page as the page will ask for it (its filters are kept in localStorage).
  loader: ({context}) => preloadQuery(context, devotionsQueries.list(storedDevotionListFilters())),
  component: DevotionListPage,
})
