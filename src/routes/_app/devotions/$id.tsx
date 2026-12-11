import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionDetailPage} from '@/pages/devotions/devotion-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/$id')({
  staticData: {pageName: 'Devotion'},
  loader: ({context, params}) => preloadQuery(context, devotionsQueries.detail(params.id)),
  component: DevotionDetailPage,
})
