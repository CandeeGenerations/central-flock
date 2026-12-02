import {CollapsibleNavGroup, NavPopoverProvider} from '@/components/collapsible-nav-group'
import {CommandPaletteProvider} from '@/components/command-palette-provider'
import {PageErrorBoundary} from '@/components/page-error-boundary'
import {Sheet, SheetContent, SheetTitle, SheetTrigger} from '@/components/ui/sheet'
import {Toaster} from '@/components/ui/sonner'
import {PageSpinner, Spinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/components/ui/tooltip'
import {useCommandPalette} from '@/hooks/use-command-palette'
import {useKeyboardShortcuts} from '@/hooks/use-keyboard-shortcuts'
import {usePrayerRequest} from '@/hooks/use-prayer-request'
import {useRouteVisitLogger} from '@/hooks/use-route-visit-logger'
import {useSidebarCollapsed} from '@/hooks/use-sidebar-collapsed'
import {logout} from '@/lib/api'
import {findActiveGroup, isChildActive, navGroups} from '@/lib/nav-config'
import {authQueries} from '@/lib/queries/auth'
import {queryKeys} from '@/lib/query-keys'
import {ThemeProvider, useTheme} from '@/lib/theme-context'
import {cn} from '@/lib/utils'
import {GroupDetailPage} from '@/pages/group-detail-page'
import {GroupsPage} from '@/pages/groups-page'
import {HomePage} from '@/pages/home-page'
import {LoginPage} from '@/pages/login-page'
import {MessageComposePage} from '@/pages/message-compose-page'
import {MessageDetailPage} from '@/pages/message-detail-page'
import {MessageHistoryPage} from '@/pages/message-history-page'
import {PeoplePage} from '@/pages/people-page'
import {PersonDetailPage} from '@/pages/person-detail-page'
import {SettingsPage} from '@/pages/settings-page'
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  HandHeart,
  Home,
  LogOut,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react'
import {Suspense, lazy, useState} from 'react'
import {
  Link,
  NavLink,
  Navigate,
  Route,
  RouterProvider,
  Routes,
  createBrowserRouter,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'

import {Sentry} from './lib/sentry'

// Hybrid code splitting: the daily core (Home, People, Groups, Messages, Settings) stays in
// the main chunk so a cold iOS relaunch does not pay a tunnel round trip for it. Everything
// else — the burst-use sub-apps, and every page that pulls in recharts — is lazy, and is
// grouped into per-cluster chunks by manualChunks in vite.config.ts.
// See docs/adr/0036-ios-relaunch-restore-not-prevent.md.
const AttendanceDashboardPage = lazy(() =>
  import('@/pages/attendance/attendance-dashboard-page').then((m) => ({default: m.AttendanceDashboardPage})),
)
const AttendanceSettingsLayout = lazy(() =>
  import('@/pages/attendance-settings/attendance-settings-layout').then((m) => ({default: m.AttendanceSettingsLayout})),
)
const CalendarPage = lazy(() => import('@/pages/calendar-page').then((m) => ({default: m.CalendarPage})))
const EventsStoryPage = lazy(() => import('@/pages/events-story-page').then((m) => ({default: m.EventsStoryPage})))
const CalendarPrintPage = lazy(() =>
  import('@/pages/calendar-print-page').then((m) => ({default: m.CalendarPrintPage})),
)
const ContactsImportPage = lazy(() =>
  import('@/pages/contacts-import-page').then((m) => ({default: m.ContactsImportPage})),
)
const DashboardPage = lazy(() => import('@/pages/dashboard-page').then((m) => ({default: m.DashboardPage})))
const DevotionAuditPage = lazy(() =>
  import('@/pages/devotions/devotion-audit-page').then((m) => ({default: m.DevotionAuditPage})),
)
const DevotionDetailPage = lazy(() =>
  import('@/pages/devotions/devotion-detail-page').then((m) => ({default: m.DevotionDetailPage})),
)
const DevotionListPage = lazy(() =>
  import('@/pages/devotions/devotion-list-page').then((m) => ({default: m.DevotionListPage})),
)
const DevotionMissingPage = lazy(() =>
  import('@/pages/devotions/devotion-missing-page').then((m) => ({default: m.DevotionMissingPage})),
)
const DevotionPassageDetailPage = lazy(() =>
  import('@/pages/devotions/devotion-passage-detail-page').then((m) => ({default: m.DevotionPassageDetailPage})),
)
const DevotionPassagesPage = lazy(() =>
  import('@/pages/devotions/devotion-passages-page').then((m) => ({default: m.DevotionPassagesPage})),
)
const DevotionScanPage = lazy(() =>
  import('@/pages/devotions/devotion-scan-page').then((m) => ({default: m.DevotionScanPage})),
)
const DevotionScripturesPage = lazy(() =>
  import('@/pages/devotions/devotion-scriptures-page').then((m) => ({default: m.DevotionScripturesPage})),
)
const DevotionStatsPage = lazy(() =>
  import('@/pages/devotions/devotion-stats-page').then((m) => ({default: m.DevotionStatsPage})),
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
const FillAmericaCampaignListPage = lazy(() =>
  import('@/pages/fill-america/campaign-list-page').then((m) => ({default: m.FillAmericaCampaignListPage})),
)
const FillAmericaCampaignViewPage = lazy(() =>
  import('@/pages/fill-america/campaign-view-page').then((m) => ({default: m.FillAmericaCampaignViewPage})),
)
const FillAmericaHouseholdsSection = lazy(() =>
  import('@/pages/fill-america/households-section').then((m) => ({default: m.FillAmericaHouseholdsSection})),
)
const GeneralSettingsSection = lazy(() =>
  import('@/pages/schedules-settings/general-section').then((m) => ({default: m.GeneralSettingsSection})),
)
const GwendolynDetailPage = lazy(() =>
  import('@/pages/devotions/gwendolyn-detail-page').then((m) => ({default: m.GwendolynDetailPage})),
)
const GwendolynListPage = lazy(() =>
  import('@/pages/devotions/gwendolyn-list-page').then((m) => ({default: m.GwendolynListPage})),
)
const GwendolynNewPage = lazy(() =>
  import('@/pages/devotions/gwendolyn-new-page').then((m) => ({default: m.GwendolynNewPage})),
)
const HymnSearchDetailPage = lazy(() =>
  import('@/pages/music/hymn-search-detail-page').then((m) => ({default: m.HymnSearchDetailPage})),
)
const HymnSearchesPage = lazy(() =>
  import('@/pages/music/hymn-searches-page').then((m) => ({default: m.HymnSearchesPage})),
)
const HymnsPrepPage = lazy(() => import('@/pages/music/hymns-prep-page').then((m) => ({default: m.HymnsPrepPage})))
const ImportPage = lazy(() => import('@/pages/import-page').then((m) => ({default: m.ImportPage})))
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
const QuoteDetailPage = lazy(() =>
  import('@/pages/sermons/quote-detail-page').then((m) => ({default: m.QuoteDetailPage})),
)
const QuoteSearchDetailPage = lazy(() =>
  import('@/pages/sermons/quote-search-detail-page').then((m) => ({default: m.QuoteSearchDetailPage})),
)
const QuoteSearchesPage = lazy(() =>
  import('@/pages/sermons/quote-searches-page').then((m) => ({default: m.QuoteSearchesPage})),
)
const QuotesPage = lazy(() => import('@/pages/sermons/quotes-page').then((m) => ({default: m.QuotesPage})))
const QuotesResearchPage = lazy(() =>
  import('@/pages/sermons/quotes-research-page').then((m) => ({default: m.QuotesResearchPage})),
)
const RecordersSection = lazy(() =>
  import('@/pages/attendance-settings/recorders-section').then((m) => ({default: m.RecordersSection})),
)
const RollListPage = lazy(() =>
  import('@/pages/sunday-school-roll/roll-list-page').then((m) => ({default: m.RollListPage})),
)
const RollViewPage = lazy(() =>
  import('@/pages/sunday-school-roll/roll-view-page').then((m) => ({default: m.RollViewPage})),
)
const RsvpDetailPage = lazy(() => import('@/pages/rsvp/rsvp-detail-page').then((m) => ({default: m.RsvpDetailPage})))
const RsvpListPage = lazy(() => import('@/pages/rsvp/rsvp-list-page').then((m) => ({default: m.RsvpListPage})))
const SchedulesSettingsLayout = lazy(() =>
  import('@/pages/schedules-settings/schedules-settings-layout').then((m) => ({default: m.SchedulesSettingsLayout})),
)
const SermonDetailPage = lazy(() =>
  import('@/pages/sermons/sermon-detail-page').then((m) => ({default: m.SermonDetailPage})),
)
const SermonsPage = lazy(() => import('@/pages/sermons/sermons-page').then((m) => ({default: m.SermonsPage})))
const ServiceTimesSection = lazy(() =>
  import('@/pages/attendance-settings/service-times-section').then((m) => ({default: m.ServiceTimesSection})),
)
const SpecialDetailPage = lazy(() =>
  import('@/pages/music/special-detail-page').then((m) => ({default: m.SpecialDetailPage})),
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
const SpecialNewPage = lazy(() => import('@/pages/music/special-new-page').then((m) => ({default: m.SpecialNewPage})))
const SpecialsListPage = lazy(() =>
  import('@/pages/music/specials-list-page').then((m) => ({default: m.SpecialsListPage})),
)
const SundaySchoolDefaultsPane = lazy(() =>
  import('@/pages/schedules-settings/sunday-school-defaults').then((m) => ({default: m.SundaySchoolDefaultsPane})),
)
const SundaySchoolDepartmentsSection = lazy(() =>
  import('@/pages/sunday-school-stats/departments-section').then((m) => ({default: m.SundaySchoolDepartmentsSection})),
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
const SundaySchoolStatsPage = lazy(() =>
  import('@/pages/sunday-school-stats/stats-page').then((m) => ({default: m.SundaySchoolStatsPage})),
)
const SundaySchoolThemesPane = lazy(() =>
  import('@/pages/schedules-settings/sunday-school-themes').then((m) => ({default: m.SundaySchoolThemesPane})),
)
const TemplateEditPage = lazy(() => import('@/pages/template-edit-page').then((m) => ({default: m.TemplateEditPage})))
const TemplatesPage = lazy(() => import('@/pages/templates-page').then((m) => ({default: m.TemplatesPage})))
const VerseStripsPage = lazy(() =>
  import('@/pages/sermons/verse-strips-page').then((m) => ({default: m.VerseStripsPage})),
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

const queryClient = new QueryClient({
  defaultOptions: {queries: {staleTime: 30_000}},
  queryCache: new QueryCache({
    onError: (error, query) => {
      // Skip the existing 401 throw from src/lib/api.ts — handled by AuthGate, not a bug.
      if (error.message === 'Unauthorized') return
      Sentry.captureException(error, {tags: {queryKey: String(query.queryKey)}})
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      if (error.message === 'Unauthorized') return
      Sentry.captureException(error)
    },
  }),
})

const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().includes('MAC')
const mod = isMac ? '⌘' : 'Ctrl+'

function AuthGate() {
  const {data, isLoading} = useQuery(authQueries.status())

  if (isLoading) {
    return (
      <div className="flex h-[calc(100dvh-var(--env-bar-h))] items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  if (data?.authRequired && !data?.authenticated) {
    return <LoginPage />
  }

  return <AppLayout />
}

function SidebarNav({onNavClick, collapsed}: {onNavClick?: () => void; collapsed?: boolean}) {
  return (
    <NavPopoverProvider>
      <nav
        className={cn(
          'flex-1 space-y-1 overflow-y-auto overflow-x-hidden',
          collapsed ? 'p-2 flex flex-col items-center' : 'p-3 md:p-2',
        )}
      >
        {navGroups.map((group) => (
          <CollapsibleNavGroup key={group.id} group={group} onNavClick={onNavClick} collapsed={collapsed} />
        ))}
      </nav>
    </NavPopoverProvider>
  )
}

function SidebarFooter({onNavClick, collapsed}: {onNavClick?: () => void; collapsed?: boolean}) {
  const {data: authStatus} = useQuery(authQueries.status())
  const qc = useQueryClient()
  const {isDark, toggleDark} = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const settingsActive = location.pathname === '/settings'

  const goToSettings = () => {
    navigate('/settings')
    onNavClick?.()
  }

  if (collapsed) {
    const iconBtnBase = 'flex items-center justify-center h-10 w-10 mx-auto rounded-md transition-colors cursor-pointer'
    return (
      <div className="p-2 border-t border-sidebar-border space-y-1 shrink-0 flex flex-col items-center">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={goToSettings}
              className={cn(
                iconBtnBase,
                settingsActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground border border-border shadow-sm dark:border-transparent dark:shadow-none'
                  : 'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
              )}
            >
              <Settings className="h-5 w-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Settings</TooltipContent>
        </Tooltip>
        <PrayerRequestButton
          tooltip
          className={cn(
            iconBtnBase,
            'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
          )}
          iconClassName="h-5 w-5"
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={toggleDark}
              className={cn(
                iconBtnBase,
                'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
              )}
            >
              {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{isDark ? 'Light Mode' : 'Dark Mode'}</TooltipContent>
        </Tooltip>
        {authStatus?.authRequired && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={async () => {
                  await logout()
                  qc.invalidateQueries({queryKey: queryKeys.authStatus})
                  onNavClick?.()
                }}
                className={cn(
                  iconBtnBase,
                  'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
                )}
              >
                <LogOut className="h-5 w-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Logout</TooltipContent>
          </Tooltip>
        )}
      </div>
    )
  }

  return (
    <div className="p-3 border-t border-sidebar-border space-y-1 shrink-0">
      <button
        type="button"
        onClick={goToSettings}
        className={cn(
          'flex items-center gap-3 md:gap-2 px-3 py-3 md:py-2 rounded-md text-base md:text-sm w-full transition-colors cursor-pointer',
          settingsActive
            ? 'bg-sidebar-accent text-sidebar-accent-foreground border border-border shadow-sm dark:border-transparent dark:shadow-none'
            : 'hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none',
        )}
      >
        <Settings className="h-5 w-5 md:h-4 md:w-4" />
        <span className="flex-1 text-left">Settings</span>
        <kbd className="text-[10px] font-mono text-sidebar-foreground/50 hidden md:inline">{mod},</kbd>
      </button>
      <PrayerRequestButton
        className="flex items-center gap-3 md:gap-2 px-3 py-3 md:py-2 rounded-md text-base md:text-sm hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none w-full transition-colors cursor-pointer"
        iconClassName="h-5 w-5 md:h-4 md:w-4"
        label="Prayer Request"
      />
      <button
        onClick={toggleDark}
        className="flex items-center gap-3 md:gap-2 px-3 py-3 md:py-2 rounded-md text-base md:text-sm hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none w-full transition-colors cursor-pointer"
      >
        {isDark ? <Sun className="h-5 w-5 md:h-4 md:w-4" /> : <Moon className="h-5 w-5 md:h-4 md:w-4" />}
        <span className="flex-1 text-left">{isDark ? 'Light Mode' : 'Dark Mode'}</span>
        <kbd className="text-[10px] font-mono text-sidebar-foreground/50 hidden md:inline">{mod}D</kbd>
      </button>
      {authStatus?.authRequired && (
        <button
          onClick={async () => {
            await logout()
            qc.invalidateQueries({queryKey: queryKeys.authStatus})
            onNavClick?.()
          }}
          className="flex items-center gap-3 md:gap-2 px-3 py-3 md:py-2 rounded-md text-base md:text-sm hover:bg-sidebar-accent/50 border border-transparent hover:border-border hover:shadow-sm dark:hover:border-transparent dark:hover:shadow-none w-full transition-colors cursor-pointer"
        >
          <LogOut className="h-5 w-5 md:h-4 md:w-4" />
          <span className="flex-1 text-left">Logout</span>
        </button>
      )}
    </div>
  )
}

const fabActions: Record<string, {label: string; to: string}> = {
  '/dashboard': {label: 'Compose', to: '/messages/compose'},
  '/people': {label: 'Add Person', to: '/people?add=1'},
  '/groups': {label: 'Create Group', to: '/groups?add=1'},
  '/messages': {label: 'Compose', to: '/messages/compose'},
  '/templates': {label: 'New Template', to: '/templates/new'},
}

// The compose form is initialized from its context — a Draft, a scheduled message, a Prayer
// Request, or a plain new message — so switching context has to remount it: pressing the
// Prayer Request shortcut while already composing must re-run the prefill. Keyed on the
// context alone, so an unrelated setSearchParams does not throw the form away.
function ComposeRoute() {
  const [params] = useSearchParams()
  const editMessageId = params.get('editMessageId')
  const draftId = params.get('draftId')
  const key = editMessageId
    ? `msg:${editMessageId}`
    : draftId
      ? `draft:${draftId}`
      : params.get('prayerRequest') === '1'
        ? 'prayer-request'
        : 'new'
  return <MessageComposePage key={key} />
}

// The Prayer Request shortcut, on every page: an urgent need should take one press. Hidden
// until Settings points at a live group and template. See plans/prayer-request.md.
function PrayerRequestButton({
  className,
  iconClassName,
  tooltip,
  label,
}: {
  className?: string
  iconClassName?: string
  tooltip?: boolean
  /** Rendered beside the icon in the expanded sidebar, where every row is icon + text. */
  label?: string
}) {
  const {ready, href} = usePrayerRequest()
  const navigate = useNavigate()
  if (!ready) return null
  const button = (
    <button type="button" onClick={() => navigate(href)} aria-label="Prayer Request" className={className}>
      <HandHeart className={iconClassName} />
      {label && <span className="flex-1 text-left">{label}</span>}
    </button>
  )
  // The tooltip is wrapped here rather than at the call site: TooltipTrigger asChild cannot
  // take the null this renders when the shortcut is not configured.
  if (!tooltip) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right">Prayer Request</TooltipContent>
    </Tooltip>
  )
}

function MobileSearchButton() {
  const {setOpen} = useCommandPalette()
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label="Open search"
      className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
    >
      <Search className="h-5 w-5" />
    </button>
  )
}

function MobileFab() {
  const location = useLocation()
  const navigate = useNavigate()
  const action = fabActions[location.pathname]
  if (!action) return null

  return (
    <button
      onClick={() => navigate(action.to)}
      aria-label={action.label}
      className="fixed right-5 bottom-28 z-50 md:hidden flex items-center justify-center h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg active:scale-95 transition-transform"
    >
      <Plus className="h-7 w-7" />
    </button>
  )
}

// See docs/adr/0008-mobile-nav-tabs-and-more-sheet.md.
const MOBILE_PRIMARY_TAB_LIMIT = 4

function BottomTabBar() {
  const location = useLocation()
  const activeGroup = findActiveGroup(location.pathname)
  const isHome = location.pathname === '/'
  const [moreOpen, setMoreOpen] = useState(false)

  const tabs: {to: string; label: string; icon: typeof Home}[] = activeGroup
    ? activeGroup.children.slice(0, MOBILE_PRIMARY_TAB_LIMIT).map((c) => ({to: c.to, label: c.label, icon: c.icon}))
    : navGroups.slice(0, MOBILE_PRIMARY_TAB_LIMIT).map((g) => ({to: g.children[0].to, label: g.label, icon: g.icon}))

  const siblings = tabs.map((t) => ({to: t.to}))
  const anyTabActive = tabs.some((t) => isChildActive(t.to, location.pathname, siblings))
  const moreActive = !isHome && !anyTabActive

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-sidebar text-sidebar-foreground border-t">
      <div className="flex items-center justify-around px-3 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <NavLink to="/" end className={({isActive}) => tabClass(isActive)}>
          <Home className="h-5 w-5" />
          <span>Home</span>
        </NavLink>
        {tabs.map(({to, label, icon: Icon}) => {
          const active = isChildActive(to, location.pathname, siblings)
          return (
            <NavLink key={to} to={to} className={() => tabClass(active)}>
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </NavLink>
          )
        })}
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger className={tabClass(moreActive)}>
            <MoreHorizontal className="h-5 w-5" />
            <span>More</span>
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[85vh] p-4 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
            <SheetTitle className="px-1 pb-2">Navigation</SheetTitle>
            <div className="overflow-y-auto">
              <NavPopoverProvider>
                <div className="space-y-1">
                  {navGroups.map((group) => (
                    <CollapsibleNavGroup key={group.id} group={group} onNavClick={() => setMoreOpen(false)} />
                  ))}
                </div>
              </NavPopoverProvider>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  )
}

function tabClass(active: boolean) {
  return cn(
    'flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-[11px] font-medium transition-colors min-w-[3.5rem]',
    active ? 'text-sidebar-accent-foreground bg-sidebar-accent' : 'text-sidebar-foreground/60',
  )
}

function AppLayout() {
  const {toggleDark} = useTheme()
  useKeyboardShortcuts(toggleDark)
  const [collapsed, setCollapsed] = useSidebarCollapsed()

  return (
    <CommandPaletteProvider>
      <AppLayoutInner collapsed={collapsed} setCollapsed={setCollapsed} />
    </CommandPaletteProvider>
  )
}

function AppLayoutInner({
  collapsed,
  setCollapsed,
}: {
  collapsed: boolean
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>
}) {
  useRouteVisitLogger()
  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex h-[calc(100dvh-var(--env-bar-h))] overflow-hidden">
        {/* Desktop Sidebar */}
        <aside
          className={cn(
            'border-r border-sidebar-border bg-sidebar text-sidebar-foreground hidden md:flex flex-col shrink-0 overflow-hidden transition-[width] duration-200',
            collapsed ? 'w-14' : 'w-56',
          )}
        >
          <div
            className={cn(
              'flex items-center border-b border-sidebar-border',
              collapsed ? 'justify-center p-2' : 'gap-2 p-4',
            )}
          >
            {!collapsed && (
              <Link to="/" className="flex-1 min-w-0">
                <img src="/logos/default-monochrome.svg" alt="Central Flock" className="h-6 dark:hidden" />
                <img src="/logos/default-monochrome-white.svg" alt="Central Flock" className="h-6 hidden dark:block" />
              </Link>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setCollapsed((v) => !v)}
                  aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  className="flex items-center justify-center h-8 w-8 rounded-md text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors cursor-pointer shrink-0"
                >
                  {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</TooltipContent>
            </Tooltip>
          </div>
          <SidebarNav collapsed={collapsed} />
          <SidebarFooter collapsed={collapsed} />
        </aside>

        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Mobile top bar */}
          {/* A 3-column grid, not absolutely positioned side buttons: the top padding carries
              the status-bar inset, and `top-1/2` would centre the icons against that padding
              instead of against the logo. Fixed side columns keep the logo centred whether or
              not the Prayer Request button is showing. */}
          <header className="md:hidden grid grid-cols-[2rem_1fr_2rem] items-center gap-2 border-b px-4 pb-3 pt-[calc(max(0.75rem,var(--safe-top))+1.25rem)] bg-background shrink-0">
            <div className="flex items-center justify-start">
              <PrayerRequestButton
                className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                iconClassName="h-5 w-5"
              />
            </div>
            <Link to="/" className="flex items-center justify-center">
              <img src="/logos/default-monochrome.svg" alt="Central Flock" className="h-5 dark:hidden" />
              <img src="/logos/default-monochrome-white.svg" alt="Central Flock" className="h-5 hidden dark:block" />
            </Link>
            <div className="flex items-center justify-end">
              <MobileSearchButton />
            </div>
          </header>

          {/* Main content */}
          <main className="flex-1 overflow-auto overscroll-none pb-48 md:pb-8">
            {/* When adding/removing routes here, keep the Cmd+K command palette in sync:
                sidebar routes derive from src/lib/nav-config.ts; non-sidebar routes need an
                explicit entry in src/lib/search/actions.ts. See CLAUDE.md → Key Patterns. */}
            <PageErrorBoundary>
              <Suspense fallback={<PageSpinner />}>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/people" element={<PeoplePage />} />
                  <Route path="/people/:id" element={<PersonDetailPage />} />
                  <Route path="/groups" element={<GroupsPage />} />
                  <Route path="/groups/:id" element={<GroupDetailPage />} />
                  <Route path="/messages" element={<MessageHistoryPage />} />
                  <Route path="/messages/compose" element={<ComposeRoute />} />
                  <Route path="/messages/:id" element={<MessageDetailPage />} />
                  <Route path="/templates" element={<TemplatesPage />} />
                  <Route path="/templates/new" element={<TemplateEditPage />} />
                  <Route path="/templates/:id/edit" element={<TemplateEditPage />} />
                  <Route path="/import" element={<ImportPage />} />
                  <Route path="/import/contacts" element={<ContactsImportPage />} />
                  <Route path="/devotions" element={<DevotionListPage />} />
                  <Route path="/devotions/stats" element={<DevotionStatsPage />} />
                  <Route path="/devotions/scan" element={<DevotionScanPage />} />
                  <Route path="/devotions/scriptures" element={<DevotionScripturesPage />} />
                  <Route path="/devotions/passages" element={<DevotionPassagesPage />} />
                  <Route path="/devotions/passages/:id" element={<DevotionPassageDetailPage />} />
                  <Route path="/devotions/audit" element={<DevotionAuditPage />} />
                  <Route path="/devotions/missing" element={<DevotionMissingPage />} />
                  <Route path="/devotions/gwendolyn" element={<GwendolynListPage />} />
                  <Route path="/devotions/gwendolyn/new" element={<GwendolynNewPage />} />
                  <Route path="/devotions/gwendolyn/:id" element={<GwendolynDetailPage />} />
                  <Route path="/devotions/new" element={<DevotionDetailPage />} />
                  <Route path="/devotions/:id" element={<DevotionDetailPage />} />
                  <Route path="/nursery" element={<NurserySchedulesPage />} />
                  <Route
                    path="/nursery/workers"
                    element={<Navigate to="/schedules/settings/nursery/workers" replace />}
                  />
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
                  <Route path="/sermons/quotes" element={<QuotesPage />} />
                  <Route path="/sermons/quotes/:id" element={<QuoteDetailPage />} />
                  <Route path="/sermons/research" element={<QuotesResearchPage />} />
                  <Route path="/sermons/searches" element={<QuoteSearchesPage />} />
                  <Route path="/sermons/searches/:id" element={<QuoteSearchDetailPage />} />
                  <Route path="/sermons/social" element={<SermonsPage />} />
                  <Route path="/sermons/social/:id" element={<SermonDetailPage />} />
                  <Route path="/sermons/verse-strips" element={<VerseStripsPage />} />
                  <Route path="/music/hymns" element={<HymnsPrepPage />} />
                  <Route path="/music/hymns/searches" element={<HymnSearchesPage />} />
                  <Route path="/music/hymns/searches/:id" element={<HymnSearchDetailPage />} />
                  <Route path="/music/specials" element={<SpecialsListPage />} />
                  <Route path="/music/specials/new" element={<SpecialNewPage />} />
                  <Route path="/music/specials/:id" element={<SpecialDetailPage />} />
                  <Route path="/calendar" element={<CalendarPage />} />
                  <Route path="/calendar/print" element={<CalendarPrintPage />} />
                  <Route path="/calendar/events-story" element={<EventsStoryPage />} />
                  <Route path="/rsvp" element={<RsvpListPage />} />
                  <Route path="/rsvp/:id" element={<RsvpDetailPage />} />
                  <Route path="/attendance" element={<AttendanceDashboardPage />} />
                  <Route path="/attendance/times" element={<Navigate to="/attendance/settings/times" replace />} />
                  <Route
                    path="/attendance/recorders"
                    element={<Navigate to="/attendance/settings/recorders" replace />}
                  />
                  <Route path="/attendance/settings" element={<AttendanceSettingsLayout />}>
                    <Route index element={<Navigate to="times" replace />} />
                    <Route path="times" element={<ServiceTimesSection />} />
                    <Route path="recorders" element={<RecordersSection />} />
                    <Route path="departments" element={<SundaySchoolDepartmentsSection />} />
                    <Route path="households" element={<FillAmericaHouseholdsSection />} />
                  </Route>
                  <Route path="/sunday-school/stats" element={<SundaySchoolStatsPage />} />
                  <Route path="/fill-america" element={<FillAmericaCampaignListPage />} />
                  <Route path="/fill-america/:id" element={<FillAmericaCampaignViewPage />} />
                  <Route path="/prayer-sheet" element={<PrayerSheetListPage />} />
                  <Route
                    path="/prayer-sheet/settings"
                    element={<Navigate to="/schedules/settings/prayer-sheet" replace />}
                  />
                  <Route path="/prayer-sheet/:id" element={<PrayerSheetEditorPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Routes>
              </Suspense>
            </PageErrorBoundary>
          </main>
        </div>

        {/* Mobile FAB + bottom tab bar */}
        <MobileFab />
        <BottomTabBar />

        <Toaster />
      </div>
    </TooltipProvider>
  )
}

// One splat route rendering the whole shell: the <Routes> inside AppLayout
// still does the real matching, so no route moves. What this buys is the data
// router — useBlocker only exists on one, and the unsaved-changes guard
// (use-unsaved-changes.ts) needs it to hold a page that has pending edits.
const router = createBrowserRouter([{path: '*', element: <AuthGate />}])

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ThemeProvider>
  )
}

export default App
