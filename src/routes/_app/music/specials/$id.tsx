import {specialsQueries} from '@/lib/queries/specials'
import {preloadQuery} from '@/lib/route-loaders'
import {SpecialDetailPage} from '@/pages/music/special-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/music/specials/$id')({
  staticData: {pageName: 'Special'},
  loader: ({context, params}) => preloadQuery(context, specialsQueries.detail(params.id)),
  component: SpecialDetailPage,
})
