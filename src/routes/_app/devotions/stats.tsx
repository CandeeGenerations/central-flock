import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionStatsPage} from '@/pages/devotions/devotion-stats-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/stats')({
  staticData: {pageName: 'Devotions Dashboard'},
  loader: ({context}) => preloadQuery(context, devotionsQueries.stats()),
  component: DevotionStatsPage,
})
