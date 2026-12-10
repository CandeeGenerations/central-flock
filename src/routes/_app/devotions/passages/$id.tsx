import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionPassageDetailPage} from '@/pages/devotions/devotion-passage-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/passages/$id')({
  staticData: {pageName: 'Passage'},
  // The page finds its passage in the whole pool.
  loader: ({context}) => preloadQuery(context, devotionsQueries.passagesPool('all')),
  component: DevotionPassageDetailPage,
})
