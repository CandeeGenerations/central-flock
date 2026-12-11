import {DevotionMissingPage} from '@/pages/devotions/devotion-missing-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/devotions/missing')({
  staticData: {pageName: 'Missing Devotions'},
  validateSearch: z.object({
    /** Prefills the date field (YYYY-MM-DD). */
    date: z.string().optional().catch(undefined),
    /** Prefills the devotion number; the audit page's missing-number badges link here with it. */
    number: z.coerce.number().int().positive().optional().catch(undefined),
  }),
  component: DevotionMissingPage,
})
