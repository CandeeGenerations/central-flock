import {homeQueries} from '@/lib/queries/home'
import {preloadQuery} from '@/lib/route-loaders'
import {DashboardPage} from '@/pages/dashboard-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/dashboard')({
  staticData: {pageName: 'Messaging Dashboard'},
  // The stat cards; the chart's range lives in the page's own state.
  loader: ({context}) => preloadQuery(context, homeQueries.stats()),
  component: DashboardPage,
})
