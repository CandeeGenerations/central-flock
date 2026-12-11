import {fillAmericaQueries} from '@/lib/queries/fill-america'
import {preloadQuery} from '@/lib/route-loaders'
import {FillAmericaCampaignListPage} from '@/pages/fill-america/campaign-list-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/fill-america/')({
  staticData: {pageName: 'Fill America'},
  validateSearch: z.object({
    /** ?new=1 opens the New Campaign dialog (the command palette's "New Fill America Campaign"). */
    new: z.literal(1).optional().catch(undefined),
  }),
  // The page shows a spinner until the campaign list is in.
  loader: ({context}) => preloadQuery(context, fillAmericaQueries.campaigns()),
  component: FillAmericaCampaignListPage,
})
