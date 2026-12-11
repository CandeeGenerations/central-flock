import {quotesQueries} from '@/lib/queries/quotes'
import {preloadQuery} from '@/lib/route-loaders'
import {QuoteDetailPage} from '@/pages/sermons/quote-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/sermons/quotes/$id')({
  staticData: {pageName: 'Quote'},
  loader: ({context, params}) => preloadQuery(context, quotesQueries.detail(params.id)),
  component: QuoteDetailPage,
})
