import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionPassagesPage} from '@/pages/devotions/devotion-passages-page'
import {storedPassagesFilter} from '@/pages/devotions/stored-list-params'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/passages/')({
  staticData: {pageName: 'Passages'},
  loader: ({context}) => preloadQuery(context, devotionsQueries.passagesPool(storedPassagesFilter())),
  component: DevotionPassagesPage,
})
