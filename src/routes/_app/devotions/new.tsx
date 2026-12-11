import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionDetailPage} from '@/pages/devotions/devotion-detail-page'
import {createFileRoute} from '@tanstack/react-router'

// The same page as /devotions/$id, with no id: an empty form numbered after the latest devotion.
export const Route = createFileRoute('/_app/devotions/new')({
  staticData: {pageName: 'New Devotion'},
  loader: ({context}) => preloadQuery(context, devotionsQueries.nextNumber()),
  component: DevotionDetailPage,
})
