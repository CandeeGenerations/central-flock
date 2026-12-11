import {gwendolynDevotionsQueries} from '@/lib/queries/gwendolyn-devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {GwendolynDetailPage} from '@/pages/devotions/gwendolyn-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/gwendolyn/$id')({
  staticData: {pageName: 'Gwendolyn Devotional'},
  loader: ({context, params}) => preloadQuery(context, gwendolynDevotionsQueries.detail(params.id)),
  component: GwendolynDetailPage,
})
