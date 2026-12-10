import {prayerSheetQueries} from '@/lib/queries/prayer-sheet'
import {preloadQuery} from '@/lib/route-loaders'
import {PrayerSheetEditorPage} from '@/pages/prayer-sheet/prayer-sheet-editor-page'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/prayer-sheet/$id')({
  staticData: {pageName: 'Prayer Sheet'},
  loader: ({context, params}) => preloadQuery(context, prayerSheetQueries.edition(params.id)),
  component: PrayerSheetEditorPage,
})
