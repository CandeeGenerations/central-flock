import {homeQueries} from '@/lib/queries/home'
import {preloadQuery} from '@/lib/route-loaders'
import {HomePage} from '@/pages/home-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/')({
  staticData: {pageName: 'Home'},
  // Daily core: kept in the main chunk (ADR 0036).
  codeSplitGroupings: [],
  loader: ({context}) => preloadQuery(context, homeQueries.home()),
  component: HomePage,
})
