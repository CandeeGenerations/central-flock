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
const PrayerSheetListPage = lazy(() =>
  import('@/pages/prayer-sheet/prayer-sheet-list-page').then((m) => ({default: m.PrayerSheetListPage})),
)
const PrayerSheetEditorPage = lazy(() =>
  import('@/pages/prayer-sheet/prayer-sheet-editor-page').then((m) => ({default: m.PrayerSheetEditorPage})),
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
          <Route path="/schedules/music" element={<MusicSchedulesListPage />} />
          <Route path="/schedules/music/scans/:id" element={<MusicScanReviewPage />} />
          <Route path="/schedules/music/:id" element={<MusicWeekViewPage />} />
          <Route path="/schedules/music/:id/service/:serviceId" element={<MusicServiceEditorPage />} />
          <Route path="/schedules/sunday-school" element={<WorkersNotesListPage />} />
          <Route path="/schedules/sunday-school/:id" element={<WorkersNotesViewPage />} />
          <Route path="/schedules/sunday-school/:id/theme" element={<WorkersNotesThemePage />} />
          <Route path="/schedules/sunday-school/:id/blocks" element={<WorkersNotesBlocksPage />} />
          <Route path="/schedules/sunday-school/:id/months" element={<WorkersNotesMonthsPage />} />
          <Route path="/schedules/sunday-school/:id/lessons" element={<WorkersNotesLessonsPage />} />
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
