import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionBackfillPage} from '@/pages/devotions/devotion-backfill-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/devotions/backfill')({
  staticData: {pageName: 'Backfill Devotions'},
  loader: ({context}) => preloadQuery(context, devotionsQueries.backfill()),
  component: DevotionBackfillPage,
})
