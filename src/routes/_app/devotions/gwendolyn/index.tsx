import {gwendolynDevotionsQueries} from '@/lib/queries/gwendolyn-devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {GwendolynListPage} from '@/pages/devotions/gwendolyn-list-page'
import {storedGwendolynListParams} from '@/pages/devotions/stored-list-params'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/gwendolyn/')({
  staticData: {pageName: 'Gwendolyn’s Devotionals'},
  // The list's first page as the page will ask for it (its filters are kept in localStorage).
  loader: ({context}) => preloadQuery(context, gwendolynDevotionsQueries.list(storedGwendolynListParams())),
  component: GwendolynListPage,
})
