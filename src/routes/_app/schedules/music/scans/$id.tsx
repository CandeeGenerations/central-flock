import {musicScanQueries} from '@/lib/queries/music-scans'
import {preloadQuery} from '@/lib/route-loaders'
import {MusicScanReviewPage} from '@/pages/music-schedule/music-scan-review-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/music/scans/$id')({
  staticData: {pageName: 'Schedule Scan'},
  loader: ({context, params}) => preloadQuery(context, musicScanQueries.detail(params.id)),
  component: MusicScanReviewPage,
})
