import {quotesQueries} from '@/lib/queries/quotes'
import {preloadQuery} from '@/lib/route-loaders'
import {QuoteSearchDetailPage} from '@/pages/sermons/quote-search-detail-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/sermons/searches/$id')({
  staticData: {pageName: 'Quote Search'},
  loader: ({context, params}) => preloadQuery(context, quotesQueries.search(params.id)),
  component: QuoteSearchDetailPage,
})
