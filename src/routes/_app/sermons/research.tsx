import {QuotesResearchPage} from '@/pages/sermons/quotes-research-page'
import {createFileRoute} from '@tanstack/react-router'

// A form: it loads nothing until it is submitted.
export const Route = createFileRoute('/_app/sermons/research')({
  staticData: {pageName: 'Quote Research'},
  component: QuotesResearchPage,
})
