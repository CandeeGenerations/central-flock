import {VerseStripsPage} from '@/pages/sermons/verse-strips-page'
import {createFileRoute} from '@tanstack/react-router'

// A form: it loads nothing until it is submitted.
export const Route = createFileRoute('/_app/sermons/verse-strips')({
  staticData: {pageName: 'Verse Strips'},
  component: VerseStripsPage,
})
