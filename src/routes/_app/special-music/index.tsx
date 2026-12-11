import {schedulesQueries} from '@/lib/queries/schedules'
import {preloadQuery} from '@/lib/route-loaders'
import {SpecialMusicSchedulesPage} from '@/pages/special-music/special-music-schedules-page'
import {createFileRoute} from '@tanstack/react-router'
import {z} from 'zod'

export const Route = createFileRoute('/_app/special-music/')({
  staticData: {pageName: 'Special Music'},
  validateSearch: z.object({
    /** ?new=1 opens the New Special Music Schedule dialog (the command palette links here). */
    new: z.literal(1).optional().catch(undefined),
  }),
  loader: ({context}) => preloadQuery(context, schedulesQueries.list('special_music')),
  component: SpecialMusicSchedulesPage,
})
