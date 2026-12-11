import {groupsQueries} from '@/lib/queries/groups'
import {preloadQuery} from '@/lib/route-loaders'
import {GroupDetailPage} from '@/pages/group-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/groups/$id')({
  staticData: {pageName: 'Group'},
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  loader: ({context, params}) => preloadQuery(context, groupsQueries.detail(params.id)),
  component: GroupDetailPage,
})
