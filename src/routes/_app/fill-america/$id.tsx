import {fillAmericaQueries} from '@/lib/queries/fill-america'
import {preloadQuery} from '@/lib/route-loaders'
import {FillAmericaCampaignViewPage} from '@/pages/fill-america/campaign-view-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/fill-america/$id')({
  loader: ({context, params}) => preloadQuery(context, fillAmericaQueries.campaign(params.id)),
  component: FillAmericaCampaignViewPage,
})
