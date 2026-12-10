import {sermonsQueries} from '@/lib/queries/sermons'
import {preloadQuery} from '@/lib/route-loaders'
import {SermonDetailPage} from '@/pages/sermons/sermon-detail-page'
import {createFileRoute} from '@tanstack/react-router'

// The sermon webhooks' alert links point at /sermons/social/:id: keep this URL.
export const Route = createFileRoute('/_app/sermons/social/$id')({
  staticData: {pageName: 'Social Content'},
  loader: ({context, params}) => preloadQuery(context, sermonsQueries.detail(params.id)),
  component: SermonDetailPage,
})
