import {PageErrorBoundary} from '@/components/page-error-boundary'
import {PageSpinner} from '@/components/ui/spinner'
import {Suspense, lazy} from 'react'
import {Navigate, Route, Routes} from 'react-router-dom'

// The pages not yet ported to TanStack Router file routes (Phase 4 step 4), matched by React Router
// inside the catch-all route (src/routes/_app/$.tsx). A section's agent moves its <Route>s out of here
// into src/routes/_app/; when this list is empty, it and the catch-all go (step 5).
// Every page left here is a React.lazy import; the daily core (ADR 0036) already has file routes.
const CalendarPage = lazy(() => import('@/pages/calendar-page').then((m) => ({default: m.CalendarPage})))
const EventsStoryPage = lazy(() => import('@/pages/events-story-page').then((m) => ({default: m.EventsStoryPage})))
const CalendarPrintPage = lazy(() =>
  import('@/pages/calendar-print-page').then((m) => ({default: m.CalendarPrintPage})),
)
const FairBoothDayPage = lazy(() =>
  import('@/pages/fair-booth/fair-booth-day-page').then((m) => ({default: m.FairBoothDayPage})),
)
const FairBoothSchedulePage = lazy(() =>
  import('@/pages/fair-booth/fair-booth-schedule-page').then((m) => ({default: m.FairBoothSchedulePage})),
)
const FairBoothSchedulesPage = lazy(() =>
  import('@/pages/fair-booth/fair-booth-schedules-page').then((m) => ({default: m.FairBoothSchedulesPage})),
)
const FairBoothSettingsSection = lazy(() =>
  import('@/pages/schedules-settings/fair-booth-section').then((m) => ({default: m.FairBoothSettingsSection})),
)
const GeneralSettingsSection = lazy(() =>
  import('@/pages/schedules-settings/general-section').then((m) => ({default: m.GeneralSettingsSection})),
)
const MusicScheduleSettingsSection = lazy(() =>
  import('@/pages/schedules-settings/music-schedule-section').then((m) => ({default: m.MusicScheduleSettingsSection})),
)
const MusicSchedulesListPage = lazy(() =>
  import('@/pages/music-schedule/music-schedules-list-page').then((m) => ({default: m.MusicSchedulesListPage})),
)
const MusicServiceEditorPage = lazy(() =>
  import('@/pages/music-schedule/service-editor-page').then((m) => ({default: m.MusicServiceEditorPage})),
)
const MusicScanReviewPage = lazy(() =>
  import('@/pages/music-schedule/music-scan-review-page').then((m) => ({default: m.MusicScanReviewPage})),
)
const MusicWeekViewPage = lazy(() =>
  import('@/pages/music-schedule/music-week-view-page').then((m) => ({default: m.MusicWeekViewPage})),
)
const NurseryDefaultsPane = lazy(() =>
  import('@/pages/schedules-settings/nursery-defaults').then((m) => ({default: m.NurseryDefaultsPane})),
)
const NurseryScheduleViewPage = lazy(() =>
  import('@/pages/nursery/nursery-schedule-view-page').then((m) => ({default: m.NurseryScheduleViewPage})),
)
const NurserySchedulesPage = lazy(() =>
  import('@/pages/nursery/nursery-schedules-page').then((m) => ({default: m.NurserySchedulesPage})),
)
const NurserySettingsSection = lazy(() =>
  import('@/pages/schedules-settings/nursery-section').then((m) => ({default: m.NurserySettingsSection})),
)
const NurseryWorkersPane = lazy(() =>
  import('@/pages/schedules-settings/nursery-workers').then((m) => ({default: m.NurseryWorkersPane})),
)
const RollListPage = lazy(() =>
  import('@/pages/sunday-school-roll/roll-list-page').then((m) => ({default: m.RollListPage})),
)
const RollViewPage = lazy(() =>
  import('@/pages/sunday-school-roll/roll-view-page').then((m) => ({default: m.RollViewPage})),
)
const SchedulesSettingsLayout = lazy(() =>
  import('@/pages/schedules-settings/schedules-settings-layout').then((m) => ({default: m.SchedulesSettingsLayout})),
)
const SpecialMusicScheduleViewPage = lazy(() =>
  import('@/pages/special-music/special-music-schedule-view-page').then((m) => ({
    default: m.SpecialMusicScheduleViewPage,
  })),
)
const SpecialMusicSchedulesPage = lazy(() =>
  import('@/pages/special-music/special-music-schedules-page').then((m) => ({default: m.SpecialMusicSchedulesPage})),
)
const SpecialMusicSettingsSection = lazy(() =>
  import('@/pages/schedules-settings/special-music-section').then((m) => ({default: m.SpecialMusicSettingsSection})),
)
const SundaySchoolDefaultsPane = lazy(() =>
  import('@/pages/schedules-settings/sunday-school-defaults').then((m) => ({default: m.SundaySchoolDefaultsPane})),
)
const SundaySchoolLessonsPane = lazy(() =>
  import('@/pages/schedules-settings/sunday-school-lessons').then((m) => ({default: m.SundaySchoolLessonsPane})),
)
const SundaySchoolRollSettingsSection = lazy(() =>
  import('@/pages/schedules-settings/sunday-school-roll-section').then((m) => ({
    default: m.SundaySchoolRollSettingsSection,
  })),
)
const SundaySchoolSettingsSection = lazy(() =>
  import('@/pages/schedules-settings/sunday-school-section').then((m) => ({default: m.SundaySchoolSettingsSection})),
)
const SundaySchoolThemesPane = lazy(() =>
  import('@/pages/schedules-settings/sunday-school-themes').then((m) => ({default: m.SundaySchoolThemesPane})),
)
const PrayerSheetListPage = lazy(() =>
  import('@/pages/prayer-sheet/prayer-sheet-list-page').then((m) => ({default: m.PrayerSheetListPage})),
)
const PrayerSheetEditorPage = lazy(() =>
  import('@/pages/prayer-sheet/prayer-sheet-editor-page').then((m) => ({default: m.PrayerSheetEditorPage})),
)
const PrayerSheetSettingsSection = lazy(() =>
  import('@/pages/schedules-settings/prayer-sheet-section').then((m) => ({default: m.PrayerSheetSettingsSection})),
)
const WorkersNotesBlocksPage = lazy(() =>
  import('@/pages/sunday-school/workers-notes-blocks-page').then((m) => ({default: m.WorkersNotesBlocksPage})),
)
const WorkersNotesLessonsPage = lazy(() =>
  import('@/pages/sunday-school/workers-notes-lessons-page').then((m) => ({default: m.WorkersNotesLessonsPage})),
)
const WorkersNotesListPage = lazy(() =>
  import('@/pages/sunday-school/workers-notes-list-page').then((m) => ({default: m.WorkersNotesListPage})),
)
const WorkersNotesMonthsPage = lazy(() =>
  import('@/pages/sunday-school/workers-notes-months-page').then((m) => ({default: m.WorkersNotesMonthsPage})),
)
const WorkersNotesThemePage = lazy(() =>
  import('@/pages/sunday-school/workers-notes-theme-page').then((m) => ({default: m.WorkersNotesThemePage})),
)
const WorkersNotesViewPage = lazy(() =>
  import('@/pages/sunday-school/workers-notes-view-page').then((m) => ({default: m.WorkersNotesViewPage})),
)

export function LegacyRoutes() {
  return (
    <PageErrorBoundary>
      <Suspense fallback={<PageSpinner />}>
        <Routes>
          <Route path="/nursery" element={<NurserySchedulesPage />} />
          <Route path="/nursery/workers" element={<Navigate to="/schedules/settings/nursery/workers" replace />} />
          <Route path="/nursery/settings" element={<Navigate to="/schedules/settings" replace />} />
          <Route path="/nursery/:id" element={<NurseryScheduleViewPage />} />
          <Route path="/special-music" element={<SpecialMusicSchedulesPage />} />
          <Route path="/special-music/:id" element={<SpecialMusicScheduleViewPage />} />
          <Route path="/schedules/music" element={<MusicSchedulesListPage />} />
          <Route path="/schedules/music/scans/:id" element={<MusicScanReviewPage />} />
          <Route path="/schedules/music/:id" element={<MusicWeekViewPage />} />
          <Route path="/schedules/music/:id/service/:serviceId" element={<MusicServiceEditorPage />} />
          <Route path="/schedules/sunday-school-rolls" element={<RollListPage />} />
          <Route path="/schedules/sunday-school-rolls/:id" element={<RollViewPage />} />
          <Route path="/schedules/sunday-school" element={<WorkersNotesListPage />} />
          <Route path="/schedules/sunday-school/:id" element={<WorkersNotesViewPage />} />
          <Route path="/schedules/sunday-school/:id/theme" element={<WorkersNotesThemePage />} />
          <Route path="/schedules/sunday-school/:id/blocks" element={<WorkersNotesBlocksPage />} />
          <Route path="/schedules/sunday-school/:id/months" element={<WorkersNotesMonthsPage />} />
          <Route path="/schedules/sunday-school/:id/lessons" element={<WorkersNotesLessonsPage />} />
          <Route path="/schedules/settings" element={<SchedulesSettingsLayout />}>
            <Route index element={<Navigate to="general" replace />} />
            <Route path="general" element={<GeneralSettingsSection />} />
            <Route path="nursery" element={<NurserySettingsSection />}>
              <Route index element={<Navigate to="defaults" replace />} />
              <Route path="defaults" element={<NurseryDefaultsPane />} />
              <Route path="workers" element={<NurseryWorkersPane />} />
            </Route>
            <Route path="special-music" element={<SpecialMusicSettingsSection />} />
            <Route path="fair-booth" element={<FairBoothSettingsSection />} />
            <Route path="music" element={<MusicScheduleSettingsSection />} />
            <Route path="sunday-school-roll" element={<SundaySchoolRollSettingsSection />} />
            <Route path="prayer-sheet" element={<PrayerSheetSettingsSection />} />
            <Route path="sunday-school" element={<SundaySchoolSettingsSection />}>
              <Route index element={<Navigate to="defaults" replace />} />
              <Route path="defaults" element={<SundaySchoolDefaultsPane />} />
              <Route path="themes" element={<SundaySchoolThemesPane />} />
              <Route path="lessons" element={<SundaySchoolLessonsPane />} />
            </Route>
          </Route>
          <Route path="/schedules/fair-booth" element={<FairBoothSchedulesPage />} />
          <Route path="/schedules/fair-booth/:id" element={<FairBoothSchedulePage />} />
          <Route path="/schedules/fair-booth/:id/day/:date" element={<FairBoothDayPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/calendar/print" element={<CalendarPrintPage />} />
          <Route path="/calendar/events-story" element={<EventsStoryPage />} />
          <Route path="/prayer-sheet" element={<PrayerSheetListPage />} />
          <Route path="/prayer-sheet/settings" element={<Navigate to="/schedules/settings/prayer-sheet" replace />} />
          <Route path="/prayer-sheet/:id" element={<PrayerSheetEditorPage />} />
        </Routes>
      </Suspense>
    </PageErrorBoundary>
  )
}
