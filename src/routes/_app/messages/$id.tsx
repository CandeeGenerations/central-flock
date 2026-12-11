import {messagesQueries} from '@/lib/queries/messages'
import {preloadQuery} from '@/lib/route-loaders'
import {MessageDetailPage} from '@/pages/message-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/messages/$id')({
  staticData: {pageName: 'Message Detail', namedByRecord: false},
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  loader: ({context, params}) => preloadQuery(context, messagesQueries.detail(params.id)),
  component: MessageDetailPage,
})
