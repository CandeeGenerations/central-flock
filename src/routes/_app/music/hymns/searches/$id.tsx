import {hymnsQueries} from '@/lib/queries/hymns'
import {preloadQuery} from '@/lib/route-loaders'
import {HymnSearchDetailPage} from '@/pages/music/hymn-search-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/music/hymns/searches/$id')({
  staticData: {pageName: 'Song Service'},
  loader: ({context, params}) => preloadQuery(context, hymnsQueries.search(params.id)),
  component: HymnSearchDetailPage,
})
