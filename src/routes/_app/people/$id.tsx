import {peopleQueries} from '@/lib/queries/people'
import {preloadQuery} from '@/lib/route-loaders'
import {PersonDetailPage} from '@/pages/person-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/people/$id')({
  staticData: {pageName: 'Contact'},
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  loader: ({context, params}) => preloadQuery(context, peopleQueries.detail(params.id)),
  component: PersonDetailPage,
})
