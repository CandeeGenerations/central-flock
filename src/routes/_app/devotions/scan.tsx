import {devotionsQueries} from '@/lib/queries/devotions'
import {preloadQuery} from '@/lib/route-loaders'
import {DevotionScanPage} from '@/pages/devotions/devotion-scan-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/devotions/scan')({
  staticData: {pageName: 'Scan Devotions'},
  validateSearch: z.object({
    /** ?draft=<id> opens a saved scan draft. Coerced, so a quoted "12" works too. */
    draft: z.coerce.number().int().positive().optional().catch(undefined),
  }),
  loader: ({context}) => preloadQuery(context, devotionsQueries.scanDrafts()),
  component: DevotionScanPage,
})
