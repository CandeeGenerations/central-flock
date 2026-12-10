import {musicScheduleQueries} from '@/lib/queries/music-schedule'
import {preloadQuery} from '@/lib/route-loaders'
import {MusicServiceEditorPage} from '@/pages/music-schedule/service-editor-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/music/$id/service/$serviceId')({
  staticData: {pageName: 'Service Order'},
  // The editor edits its service inside the week's detail.
  loader: ({context, params}) => preloadQuery(context, musicScheduleQueries.detail(params.id)),
  component: MusicServiceEditorPage,
})
