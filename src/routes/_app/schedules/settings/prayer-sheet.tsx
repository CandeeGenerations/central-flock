import {prayerSheetQueries} from '@/lib/queries/prayer-sheet'
import {preloadQuery} from '@/lib/route-loaders'
import {PrayerSheetSettingsSection} from '@/pages/schedules-settings/prayer-sheet-section'
import {createFileRoute} from '@tanstack/react-router'

export const Route = createFileRoute('/_app/schedules/settings/prayer-sheet')({
  staticData: {pageName: 'Document Settings · Prayer Sheet'},
  loader: ({context}) =>
    Promise.all([
      preloadQuery(context, prayerSheetQueries.settings()),
      preloadQuery(context, prayerSheetQueries.ministryItems()),
    ]),
  component: PrayerSheetSettingsSection,
})
