import {musicScanQueries} from '@/lib/queries/music-scans'
import {musicScheduleQueries} from '@/lib/queries/music-schedule'
import {preloadQuery} from '@/lib/route-loaders'
import {MusicSchedulesListPage} from '@/pages/music-schedule/music-schedules-list-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/schedules/music/')({
  staticData: {pageName: 'Music Schedules'},
  validateSearch: z.object({
    /** ?new=1 opens New Week on arrival (the command palette's "New Music Schedule Week"). */
    new: z.literal(1).optional().catch(undefined),
    /** ?scan=1 opens the photo capture dialog (the palette's "from photos" action). */
    scan: z.literal(1).optional().catch(undefined),
  }),
  // The list opens on this year's weeks, with the year picker and any pending scans.
  loader: ({context}) =>
    Promise.all([
      preloadQuery(context, musicScheduleQueries.years()),
      preloadQuery(context, musicScheduleQueries.list(new Date().getFullYear())),
      preloadQuery(context, musicScanQueries.list()),
    ]),
  component: MusicSchedulesListPage,
})
