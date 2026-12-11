import {musicScheduleQueries} from '@/lib/queries/music-schedule'
import {preloadQuery} from '@/lib/route-loaders'
import {MusicWeekViewPage} from '@/pages/music-schedule/music-week-view-page'
import {createFileRoute} from '@tanstack/react-router'

// An index route, not $id.tsx: the service editor is a sibling page, not rendered inside the week.
export const Route = createFileRoute('/_app/schedules/music/$id/')({
  staticData: {pageName: 'Music Schedule'},
  loader: ({context, params}) => preloadQuery(context, musicScheduleQueries.detail(params.id)),
  component: MusicWeekViewPage,
})
