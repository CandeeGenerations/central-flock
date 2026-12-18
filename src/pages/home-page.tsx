import {PinsGrid} from '@/components/home/pins-grid'
import {WeekAhead} from '@/components/home/week-ahead'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {PageSpinner} from '@/components/ui/spinner'
import {usePrayerRequest} from '@/hooks/use-prayer-request'
import {type HomeAttention, logout} from '@/lib/api'
import {localDateFromUTC, localTimeFromUTC} from '@/lib/date'
import {authQueries} from '@/lib/queries/auth'
import {homeQueries} from '@/lib/queries/home'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {usageQueries} from '@/lib/queries/usage'
import {queryKeys} from '@/lib/query-keys'
import {type RsvpListSummary} from '@/lib/rsvp-api'
import {dismissUnsent, listUnsent, unsentComposeSearch} from '@/lib/unsent-message'
import {type RecentEntity} from '@/lib/usage-api'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, type LinkProps} from '@tanstack/react-router'
import {
  AlertTriangle,
  Baby,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  FileText,
  FolderOpen,
  GraduationCap,
  HandHeart,
  Hash,
  ListMusic,
  LogOut,
  Megaphone,
  MessageSquare,
  Music,
  Quote,
  ScrollText,
  Search,
  Settings,
  Sparkles,
  Tent,
  Users,
  X,
} from 'lucide-react'
import type {LucideIcon} from 'lucide-react'
import {type ReactNode, useState} from 'react'

export function HomePage() {
  const queryClient = useQueryClient()
  const {data, isLoading} = useQuery(homeQueries.home())
  const {data: authStatus} = useQuery(authQueries.status())
  const {data: recents} = useQuery(usageQueries.recents())

  if (isLoading || !data) return <PageSpinner />

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Home</h1>
        <PrayerRequestHomeButton />
      </div>

      {/* Needs attention */}
      <NeedsAttention attention={data.attention} />

      {/* Today's RSVPs */}
      <TodaysRsvps />

      {/* On a wide screen (a computer, or an iPad in landscape) Pins and Jump back in sit beside the
          Week Ahead; below lg they stack. Their grids size to their column (container queries). */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="@container min-w-0 space-y-6">
          {/* Pins */}
          <PinsGrid />

          {/* Jump back in */}
          <JumpBackIn recents={recents ?? []} />
        </div>

        {/* The next seven days */}
        <div className="min-w-0">
          <WeekAhead />
        </div>
      </div>

      {/* Mobile settings & logout */}
      <div className="md:hidden grid grid-cols-2 gap-3 pt-2">
        <Link to="/settings">
          <Button variant="outline" className="w-full">
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </Button>
        </Link>
        {authStatus?.authRequired && (
          <Button
            variant="outline"
            className="w-full"
            onClick={async () => {
              await logout()
              queryClient.invalidateQueries({queryKey: queryKeys.authStatus})
            }}
          >
            <LogOut className="h-4 w-4 mr-2" />
            Logout
          </Button>
        )}
      </div>
    </div>
  )
}

// One press sends the prayer chain a request: compose opens with the configured group and
// template already chosen. Hidden until Settings points at a live group and template.
function PrayerRequestHomeButton() {
  const {ready} = usePrayerRequest()
  if (!ready) return null
  return (
    <Link to="/messages/compose" search={{prayerRequest: 1}}>
      <Button>
        <HandHeart className="h-4 w-4 mr-2" />
        Prayer Request
      </Button>
    </Link>
  )
}

// --- Needs attention -------------------------------------------------------

function NeedsAttention({attention}: {attention: HomeAttention}) {
  // A cold icon launch goes to start_url ("/"), not back to the compose page, so an
  // Unsent Message is surfaced here instead of hijacking where the app opens.
  // Unlike every other segment this one is client-side — the buffer only exists on
  // this device. See docs/adr/0036-ios-relaunch-restore-not-prevent.md.
  const [unsent, setUnsent] = useState(() => listUnsent())

  // Each segment renders its own link: the Messages ones are typed routes, the rest are still legacy.
  const linkClass = 'rounded px-1 py-0.5 font-medium hover:bg-amber-500/20 transition-colors'
  const segments: {key: string; label: string; link: (label: string) => ReactNode; onDismiss?: () => void}[] = []
  if (unsent.length > 0)
    segments.push({
      key: 'unsent',
      label: unsent.length === 1 ? 'Unsent message' : `${unsent.length} unsent messages`,
      link: (label) => (
        <Link to="/messages/compose" search={unsentComposeSearch(unsent[0].key)} className={linkClass}>
          {label}
        </Link>
      ),
      // Dismiss hides the notice only. Discarding the text is done on the compose
      // page, where you can see what you are throwing away.
      onDismiss: () => {
        for (const u of unsent) dismissUnsent(u.key)
        setUnsent([])
      },
    })
  if (attention.draftsOlderThan2Days > 0)
    segments.push({
      key: 'drafts',
      label: `${attention.draftsOlderThan2Days} draft${attention.draftsOlderThan2Days !== 1 ? 's' : ''}`,
      link: (label) => (
        <Link to="/messages" search={{tab: 'drafts'}} className={linkClass}>
          {label}
        </Link>
      ),
    })
  if (attention.rsvpsNeedingReplies > 0)
    segments.push({
      key: 'rsvp',
      label: `${attention.rsvpsNeedingReplies} RSVP${attention.rsvpsNeedingReplies !== 1 ? 's' : ''} need replies`,
      link: (label) => (
        <Link to="/rsvp" className={linkClass}>
          {label}
        </Link>
      ),
    })
  if (attention.nurseryNextMonthUnfinalized)
    segments.push({
      key: 'nursery',
      label: `Nursery (${attention.nurseryNextMonthLabel})`,
      link: (label) => (
        <Link to="/nursery" className={linkClass}>
          {label}
        </Link>
      ),
    })
  if (attention.devotionsIncomplete > 0)
    segments.push({
      key: 'devotions',
      label: `${attention.devotionsIncomplete} devotion${attention.devotionsIncomplete !== 1 ? 's' : ''}`,
      link: (label) => (
        <Link to="/devotions/stats" className={linkClass}>
          {label}
        </Link>
      ),
    })

  if (segments.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm">
      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-500 shrink-0" />
      <span className="font-medium text-amber-700 dark:text-amber-400 mr-1">Needs attention</span>
      {segments.map((seg, i) => (
        <span key={seg.key} className="flex items-center gap-1">
          {i > 0 && <span className="text-muted-foreground">&middot;</span>}
          {seg.link(seg.label)}
          {seg.onDismiss && (
            <button
              type="button"
              aria-label={`Dismiss ${seg.label}`}
              onClick={seg.onDismiss}
              className="rounded p-0.5 text-muted-foreground hover:bg-amber-500/20 hover:text-foreground transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </span>
      ))}
    </div>
  )
}

// --- Today's RSVPs --------------------------------------------------------

function localDateOf(list: RsvpListSummary): string | null {
  // Standalone date wins (same override rule as the server's effectiveDate). Calendar starts
  // are UTC, so take the local date — an evening event's UTC date is already tomorrow.
  if (list.standaloneDate) return list.standaloneDate
  return list.calendarEventStartDate ? localDateFromUTC(list.calendarEventStartDate) : null
}

function formatHHmm(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm
  const ampm = h < 12 ? 'AM' : 'PM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}${m > 0 ? `:${String(m).padStart(2, '0')}` : ''} ${ampm}`
}

function TodaysRsvps() {
  // Archived included: the server's archive cutoff is a UTC date, which drops today's lists
  // in the evening. Filtering on the local date here keeps them up until local midnight.
  // The interval re-renders the page so a tab left open past midnight hides the card.
  const {data: lists} = useQuery({
    ...rsvpQueries.lists(true),
    refetchInterval: 5 * 60 * 1000,
  })

  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const todays = (lists ?? []).filter((l) => localDateOf(l) === today)
  if (todays.length === 0) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarCheck className="h-4 w-4 text-muted-foreground" />
          Today's RSVPs
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-1">
          {todays.map((list) => {
            const time =
              list.standaloneTime ??
              (list.calendarEventStartDate ? localTimeFromUTC(list.calendarEventStartDate) : null)
            return (
              <Link
                key={list.id}
                to="/rsvp/$id"
                params={{id: String(list.id)}}
                className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-muted/50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{list.name}</p>
                  <p className="text-xs text-muted-foreground flex flex-wrap gap-x-2">
                    <span className="text-emerald-700 dark:text-emerald-400">Yes {list.counts.yes}</span>
                    <span className="text-rose-700 dark:text-rose-400">No {list.counts.no}</span>
                    <span className="text-amber-700 dark:text-amber-400">Maybe {list.counts.maybe}</span>
                    <span>No response {list.counts.no_response}</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-lg font-semibold tabular-nums leading-none">{list.counts.expectedAttendees}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    attending{time ? ` · ${formatHHmm(time)}` : ''}
                  </p>
                </div>
              </Link>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

// --- Jump back in ----------------------------------------------------------

// One entry per entityType in server/services/usage-entity-resolver.ts. A type
// missing here still works — it just falls back to a generic hash.
const ENTITY_ICON: Record<string, LucideIcon> = {
  person: Users,
  group: FolderOpen,
  message: MessageSquare,
  template: FileText,
  devotion: BookOpen,
  passage: Sparkles,
  gwendolyn_devotion: BookOpen,
  quote: Quote,
  quote_search: Search,
  sermon: ScrollText,
  special: Music,
  hymn_search: Music,
  special_music_schedule: Music,
  music_schedule: ListMusic,
  nursery_schedule: Baby,
  fair_booth_schedule: Tent,
  workers_notes_edition: GraduationCap,
  sunday_school_roll: ClipboardList,
  'fill-america-campaign': Megaphone,
  rsvp_list: CalendarCheck,
}

function JumpBackIn({recents}: {recents: RecentEntity[]}) {
  if (recents.length === 0) return null
  // One even grid of one-line rows: the page you were on, its section beneath in small type.
  const items = recents.slice(0, 6)
  return (
    <section>
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-2">Jump back in</h2>
      <div className="grid grid-cols-1 gap-1 @md:grid-cols-2 @3xl:grid-cols-3">
        {items.map((item) => {
          const Icon = ENTITY_ICON[item.entityType] ?? Hash
          // The server's path can point into any section, so it is a URL, not a typed route.
          return (
            <Link
              key={item.path}
              to={item.path as LinkProps['to']}
              title={`${item.label} · ${item.typeLabel}`}
              className="flex min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/50"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
                <Icon className="h-4 w-4 text-muted-foreground" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{item.typeLabel}</span>
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
