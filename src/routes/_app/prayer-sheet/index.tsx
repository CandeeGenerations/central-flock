import {prayerSheetQueries} from '@/lib/queries/prayer-sheet'
import {preloadQuery} from '@/lib/route-loaders'
import {PrayerSheetListPage} from '@/pages/prayer-sheet/prayer-sheet-list-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/prayer-sheet/')({
  staticData: {pageName: 'Prayer Sheets'},
  validateSearch: z.object({
    /** ?new=1 opens New Edition on arrival (the command palette's "New Prayer Sheet Edition"). */
    new: z.literal(1).optional().catch(undefined),
    /** ?import=1 opens Import Photo on arrival (the palette's "Import Prayer Sheet Photo"). */
    import: z.literal(1).optional().catch(undefined),
  }),
  // The first page of editions, every year, as the page asks for it, and the year picker.
  loader: ({context}) =>
    Promise.all([
      preloadQuery(context, prayerSheetQueries.editions({page: 1})),
      preloadQuery(context, prayerSheetQueries.editionYears()),
    ]),
  component: PrayerSheetListPage,
})
