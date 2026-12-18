import {PageHeader} from '@/components/page-header'
import {RsvpListCreateDialog} from '@/components/rsvp/rsvp-list-create-dialog'
import {Button} from '@/components/ui/button'
import {CalendarDayButton, Calendar as CalendarWidget} from '@/components/ui/calendar'
import {Card, CardContent} from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner, Spinner} from '@/components/ui/spinner'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {type CalendarEvent, type EventType, setEventTypePick, triggerCalendarSync} from '@/lib/api'
import {calendarQueries} from '@/lib/queries/calendar'
import {settingsQueries} from '@/lib/queries/settings'
import {queryKeys} from '@/lib/query-keys'
import {cn} from '@/lib/utils'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  MapPin,
  RefreshCw,
  Repeat,
  Settings,
  Tag,
  X,
} from 'lucide-react'
import {type ComponentProps, createContext, use, useEffect, useMemo, useState} from 'react'
import type {DayButton} from 'react-day-picker'
import {toast} from 'sonner'

const DAYS_AHEAD = 180
const FALLBACK_COLOR = '#6B7280'
/** The Types filter's key for events with no Event Type. */
const NO_TYPE = 'none'

const typeKey = (event: CalendarEvent) => (event.typeId === null ? NO_TYPE : String(event.typeId))

const monthYearFormat = new Intl.DateTimeFormat(undefined, {month: 'long', year: 'numeric'})
const weekdayShortFormat = new Intl.DateTimeFormat(undefined, {weekday: 'short'})
const monthShortFormat = new Intl.DateTimeFormat(undefined, {month: 'short'})
const shortDateFormat = new Intl.DateTimeFormat(undefined, {weekday: 'short', month: 'short', day: 'numeric'})
const timeFormat = new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'})

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The last day an event covers: an all-day event's end is the midnight after its last day. */
function lastDayOf(event: CalendarEvent): Date {
  const end = new Date(event.endDate)
  return startOfDay(event.allDay ? new Date(end.getTime() - 1) : end)
}

function eventDayKeys(event: CalendarEvent): string[] {
  const cursor = startOfDay(new Date(event.startDate))
  const endDay = lastDayOf(event)
  const keys: string[] = []
  for (let i = 0; cursor <= endDay && i < 366; i++) {
    keys.push(dayKey(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return keys
}

/** The time line under an event's title; the day itself is the group it sits in. */
function formatWhen(event: CalendarEvent): string {
  const start = new Date(event.startDate)
  const end = new Date(event.endDate)
  if (event.allDay) {
    const last = lastDayOf(event)
    return sameDay(start, last) ? 'All day' : `All day · through ${shortDateFormat.format(last)}`
  }
  if (sameDay(start, end)) return `${timeFormat.format(start)} – ${timeFormat.format(end)}`
  return `${timeFormat.format(start)} – ${shortDateFormat.format(end)}, ${timeFormat.format(end)}`
}

function formatRelative(iso: string | null | undefined): string {
  if (!iso) return 'never'
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60_000) return 'just now'
  const mins = Math.round(diff / 60_000)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.round(hrs / 24)}d ago`
}

interface DayGroup {
  key: string
  date: Date
  events: CalendarEvent[]
}

/** Groups sorted events by day; `floor` moves events that began before it (multi-day) onto it. */
function groupByDay(events: CalendarEvent[], floor?: Date): DayGroup[] {
  const groups: DayGroup[] = []
  const byKey = new Map<string, DayGroup>()
  for (const event of events) {
    const start = startOfDay(new Date(event.startDate))
    const date = floor && start < floor ? floor : start
    const key = dayKey(date)
    let group = byKey.get(key)
    if (!group) {
      group = {key, date, events: []}
      byKey.set(key, group)
      groups.push(group)
    }
    group.events.push(event)
  }
  return groups.toSorted((a, b) => a.date.getTime() - b.date.getTime())
}

// The mini calendar's day cells read their event colours from here, so the DayButton component
// stays one stable type instead of a new closure every render.
const DayColorsContext = createContext<Map<string, string[]>>(new Map())

function DotsDayButton({children, ...props}: ComponentProps<typeof DayButton>) {
  const colors = use(DayColorsContext).get(dayKey(props.day.date)) ?? []
  return (
    <CalendarDayButton {...props}>
      {children}
      <span className="flex h-1.5 items-center gap-0.5 opacity-100!" aria-hidden>
        {colors.slice(0, 3).map((color) => (
          <span key={color} className="size-1.5 rounded-full" style={{backgroundColor: color}} />
        ))}
      </span>
    </CalendarDayButton>
  )
}

export function CalendarPage() {
  const [displayedMonth, setDisplayedMonth] = useState<Date>(() => startOfMonth(new Date()))
  const [selectedDay, setSelectedDay] = useState<Date | undefined>()
  const [dismissedMissing, setDismissedMissing] = useState<Set<string>>(new Set())
  // The sidebar's filters: calendars and types switched off, kept in this browser between visits.
  // Stored as what's hidden, so a new calendar or type shows until it is switched off.
  const [hiddenCalendarList, setHiddenCalendarList] = usePersistedState<string[]>(
    'upcoming-events:hidden-calendars',
    [],
  )
  const [hiddenTypeList, setHiddenTypeList] = usePersistedState<string[]>('upcoming-events:hidden-types', [])
  const [rsvpFromEvent, setRsvpFromEvent] = useState<{eventUid: string; title: string} | null>(null)
  const [search, setSearch] = useState('')

  const queryClient = useQueryClient()
  const {data: settings} = useQuery(settingsQueries.all())

  const configuredCalendars: string[] = useMemo(() => {
    const raw = settings?.churchCalendarNames
    if (!raw) return []
    try {
      return JSON.parse(raw) as string[]
    } catch {
      return []
    }
  }, [settings])

  const {data, isLoading, error, refetch, isFetching} = useQuery({
    ...calendarQueries.events(DAYS_AHEAD),
    enabled: configuredCalendars.length > 0,
    retry: false,
  })

  const syncMutation = useMutation({
    mutationFn: triggerCalendarSync,
    onSettled: () => {
      // A sync rewrites the synced events, which the page, the palette, the RSVP event picker and
      // Home's upcoming events all read.
      queryClient.invalidateQueries({queryKey: queryKeys.calendarEvents()})
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpCalendarEvents})
      queryClient.invalidateQueries({queryKey: queryKeys.home})
    },
  })

  const handleSync = () => syncMutation.mutate()
  const isBusy = isFetching || syncMutation.isPending

  const allCalendarNames = data?.calendarNames ?? configuredCalendars
  const calendarColorOf = (name: string) => data?.calendarColors?.[name] ?? FALLBACK_COLOR
  const eventTypes = useMemo(() => data?.eventTypes ?? [], [data])
  // With no types the Types toggles aren't shown, so a saved "No type" hide must not empty the page.
  // Keys of deleted types are dropped too.
  const hiddenTypes = useMemo(() => {
    if (eventTypes.length === 0) return new Set<string>()
    const live = new Set([NO_TYPE, ...eventTypes.map((t) => String(t.id))])
    return new Set(hiddenTypeList.filter((k) => live.has(k)))
  }, [hiddenTypeList, eventTypes])
  const typesById = useMemo(() => new Map(eventTypes.map((t) => [t.id, t])), [eventTypes])
  // An event wears its type's colour; an untyped one, its calendar's.
  const eventColor = (event: CalendarEvent) =>
    (event.typeId !== null ? typesById.get(event.typeId)?.color : undefined) ??
    data?.calendarColors?.[event.calendarName] ??
    FALLBACK_COLOR

  const pickType = useMutation({
    mutationFn: ({eventUid, typeId}: {eventUid: string; typeId: number | null | 'auto'}) =>
      setEventTypePick(eventUid, typeId),
    onSuccess: () => queryClient.invalidateQueries({queryKey: queryKeys.calendarEvents()}),
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not set the type'),
  })

  const toggleIn = (list: string[], item: string) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
  const toggleType = (key: string) => setHiddenTypeList((prev) => toggleIn(prev, key))
  const toggleCalendar = (name: string) => setHiddenCalendarList((prev) => toggleIn(prev, name))

  const effectiveEnabled = useMemo(() => {
    const names = data?.calendarNames ?? configuredCalendars
    // With one calendar its toggle is disabled, so a name hidden back when there were two must not
    // stay hidden (it would empty the page with no way back).
    if (names.length <= 1) return new Set(names)
    const hidden = new Set(hiddenCalendarList)
    return new Set(names.filter((n) => !hidden.has(n)))
  }, [hiddenCalendarList, data, configuredCalendars])

  const visibleEvents = useMemo(
    () => (data?.events ?? []).filter((e) => effectiveEnabled.has(e.calendarName) && !hiddenTypes.has(typeKey(e))),
    [data, effectiveEnabled, hiddenTypes],
  )

  // Each day's calendar colours, for the dots under the mini calendar's dates.
  const dayColors = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const event of visibleEvents) {
      const color =
        (event.typeId !== null ? typesById.get(event.typeId)?.color : undefined) ??
        data?.calendarColors?.[event.calendarName] ??
        FALLBACK_COLOR
      for (const key of eventDayKeys(event)) {
        const colors = map.get(key) ?? []
        if (!colors.includes(color)) colors.push(color)
        map.set(key, colors)
      }
    }
    return map
  }, [visibleEvents, data, typesById])

  // Searching leaves the month behind on purpose: "when is the fall banquet"
  // cannot be answered by a filter that only ever looks at one month, and
  // month-by-month hunting for it is the thing being replaced.
  const q = search.trim().toLowerCase()
  const groups = useMemo(() => {
    if (q) {
      const matches = visibleEvents.filter((e) =>
        [e.title, e.location, e.calendarName, e.typeId !== null ? typesById.get(e.typeId)?.name : null].some((f) =>
          f?.toLowerCase().includes(q),
        ),
      )
      return groupByDay(matches.toSorted((a, b) => a.startDate.localeCompare(b.startDate)))
    }
    const monthStart = displayedMonth.getTime()
    const monthEnd = addMonths(displayedMonth, 1).getTime()
    const inMonth = visibleEvents.filter(
      (e) => new Date(e.startDate).getTime() < monthEnd && new Date(e.endDate).getTime() > monthStart,
    )
    return groupByDay(
      inMonth.toSorted((a, b) => a.startDate.localeCompare(b.startDate)),
      displayedMonth,
    )
  }, [visibleEvents, displayedMonth, q, typesById])

  const eventCount = groups.reduce((n, g) => n + g.events.length, 0)

  // Picking a day in the mini calendar scrolls the agenda to it, or to the next day that has events.
  const selectedKey = selectedDay ? dayKey(selectedDay) : null
  const targetKey = selectedKey ? groups.find((g) => g.key >= selectedKey)?.key : undefined
  useEffect(() => {
    if (!targetKey) return
    document.getElementById(`day-${targetKey}`)?.scrollIntoView({behavior: 'smooth', block: 'start'})
  }, [targetKey, selectedKey])

  const goToMonth = (month: Date) => {
    setDisplayedMonth(startOfMonth(month))
    setSelectedDay(undefined)
  }

  const pickDay = (day: Date | undefined) => {
    setSearch('')
    setSelectedDay(day)
    if (day) setDisplayedMonth(startOfMonth(day))
  }

  const missingToShow = (data?.missing ?? []).filter((m) => !dismissedMissing.has(m))
  const syncButton = (
    <Button variant="outline" size="sm" onClick={handleSync} disabled={isBusy}>
      {isBusy ? <Spinner size="sm" /> : <RefreshCw />}
      Sync now
    </Button>
  )

  if (configuredCalendars.length === 0 && !isLoading) {
    return (
      <div className="p-4 md:p-6 space-y-6">
        <PageHeader title="Upcoming Events" actions={syncButton} />
        <EmptyState
          title="No calendars configured"
          body="Choose which calendars to show in Settings."
          action={
            <Link to="/settings/calendar">
              <Button variant="outline" size="sm">
                <Settings />
                Open Settings
              </Button>
            </Link>
          }
        />
      </div>
    )
  }

  if (isLoading) return <PageSpinner />

  if (error) {
    const msg = error instanceof Error ? error.message : String(error)
    const isAccessDenied = msg.toLowerCase().includes('access denied') || msg.toLowerCase().includes('not authorized')
    return (
      <div className="p-4 md:p-6 space-y-6">
        <PageHeader title="Upcoming Events" actions={syncButton} />
        <EmptyState
          tone="destructive"
          title={isAccessDenied ? 'Calendar Access Denied' : 'Error loading events'}
          body={
            isAccessDenied
              ? 'Grant Calendar access in System Settings → Privacy & Security → Calendars, then refresh.'
              : msg
          }
          action={
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <RefreshCw />
              Retry
            </Button>
          }
        />
      </div>
    )
  }

  const lastSyncError = syncMutation.data?.ok === false ? syncMutation.data.error : data?.lastSyncError
  const monthLabel = monthYearFormat.format(displayedMonth)
  const isCurrentMonth = sameDay(displayedMonth, startOfMonth(new Date()))
  const showCalendarName = allCalendarNames.length > 1

  return (
    <div className="p-4 md:p-6 space-y-6">
      <PageHeader
        title="Upcoming Events"
        subtitle={`Next ${DAYS_AHEAD} days · last synced ${formatRelative(data?.lastSyncedAt ?? null)}`}
        actions={syncButton}
      />

      {lastSyncError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Last sync failed: {lastSyncError}
        </div>
      )}

      {missingToShow.map((name) => (
        <div
          key={name}
          className="flex items-center justify-between gap-2 rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm dark:border-yellow-900 dark:bg-yellow-950"
        >
          <span className="text-yellow-800 dark:text-yellow-200">
            Calendar &ldquo;{name}&rdquo; is no longer available — update in{' '}
            <Link to="/settings/calendar" className="underline">
              Settings
            </Link>
            .
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Dismiss"
            className="text-yellow-700 dark:text-yellow-300"
            onClick={() => setDismissedMissing((prev) => new Set([...prev, name]))}
          >
            <X />
          </Button>
        </div>
      ))}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        {/* Agenda */}
        <Card className="py-0">
          <CardContent className="p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 md:px-6">
              {q ? (
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-semibold">Matching &ldquo;{search.trim()}&rdquo;</h2>
                  <p className="text-xs text-muted-foreground">
                    {eventCount} {eventCount === 1 ? 'event' : 'events'} in the next {DAYS_AHEAD} days
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Previous month"
                    onClick={() => goToMonth(addMonths(displayedMonth, -1))}
                  >
                    <ChevronLeft />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Next month"
                    onClick={() => goToMonth(addMonths(displayedMonth, 1))}
                  >
                    <ChevronRight />
                  </Button>
                  <div className="ml-1 min-w-0">
                    <h2 className="text-lg font-semibold leading-tight">{monthLabel}</h2>
                    <p className="text-xs text-muted-foreground">
                      {eventCount} {eventCount === 1 ? 'event' : 'events'}
                    </p>
                  </div>
                  {!isCurrentMonth && (
                    <Button variant="outline" size="xs" className="ml-2" onClick={() => goToMonth(new Date())}>
                      Today
                    </Button>
                  )}
                </div>
              )}
              <SearchInput
                value={search}
                onChange={setSearch}
                onClear={() => setSearch('')}
                placeholder="Search all events…"
                containerClassName="w-full sm:w-64"
              />
            </div>

            {groups.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-3">
                <CalendarIcon className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {q ? `No events match “${search.trim()}”.` : `Nothing on the calendar in ${monthLabel}.`}
                </p>
                {!q && (
                  <Button variant="outline" size="sm" onClick={() => goToMonth(addMonths(displayedMonth, 1))}>
                    Next month
                    <ChevronRight />
                  </Button>
                )}
              </div>
            ) : (
              <div className="divide-y">
                {groups.map((group, i) => {
                  const newMonth = q && (i === 0 || group.date.getMonth() !== groups[i - 1].date.getMonth())
                  const isToday = sameDay(group.date, new Date())
                  return (
                    <div key={group.key}>
                      {newMonth && (
                        <h3 className="bg-muted/40 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:px-6">
                          {monthYearFormat.format(group.date)}
                        </h3>
                      )}
                      <section
                        id={`day-${group.key}`}
                        aria-label={shortDateFormat.format(group.date)}
                        className={cn(
                          'flex scroll-mt-20 gap-4 px-4 py-4 transition-colors md:px-6',
                          group.key === targetKey && 'bg-primary/5',
                        )}
                      >
                        <div className="w-12 shrink-0 text-center">
                          <div className="text-xs font-medium uppercase text-muted-foreground">
                            {weekdayShortFormat.format(group.date)}
                          </div>
                          <div
                            className={cn(
                              'mx-auto mt-0.5 flex size-10 items-center justify-center rounded-full text-xl font-semibold tabular-nums',
                              isToday && 'bg-primary text-primary-foreground',
                            )}
                          >
                            {group.date.getDate()}
                          </div>
                          {q && (
                            <div className="text-xs text-muted-foreground">{monthShortFormat.format(group.date)}</div>
                          )}
                        </div>
                        <ul className="min-w-0 flex-1 space-y-2">
                          {group.events.map((event, idx) => (
                            <EventRow
                              key={`${event.id}-${event.startDate}-${idx}`}
                              event={event}
                              color={eventColor(event)}
                              eventType={event.typeId !== null ? typesById.get(event.typeId) : undefined}
                              eventTypes={eventTypes}
                              showCalendarName={showCalendarName}
                              onPickType={(typeId) => pickType.mutate({eventUid: event.id, typeId})}
                              onStartRsvp={() => setRsvpFromEvent({eventUid: event.id, title: event.title || ''})}
                            />
                          ))}
                        </ul>
                      </section>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Mini calendar and calendar filter */}
        <aside className="space-y-4 lg:sticky lg:top-20">
          <Card className="py-0">
            <CardContent className="flex justify-center p-3">
              <DayColorsContext value={dayColors}>
                <CalendarWidget
                  mode="single"
                  month={displayedMonth}
                  onMonthChange={goToMonth}
                  selected={selectedDay}
                  onSelect={pickDay}
                  style={{'--cell-size': '2.4rem'} as React.CSSProperties}
                  className="p-0"
                  components={{DayButton: DotsDayButton}}
                />
              </DayColorsContext>
            </CardContent>
          </Card>

          {allCalendarNames.length > 0 && (
            <Card className="py-0">
              <CardContent className="space-y-1 p-3">
                <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Calendars
                </p>
                {allCalendarNames.map((name) => {
                  const isOn = effectiveEnabled.has(name)
                  const color = calendarColorOf(name)
                  return (
                    <Button
                      key={name}
                      variant="ghost"
                      size="sm"
                      aria-pressed={isOn}
                      disabled={allCalendarNames.length === 1}
                      onClick={() => toggleCalendar(name)}
                      className={cn(
                        'w-full justify-start gap-2.5 disabled:opacity-100',
                        !isOn && 'text-muted-foreground',
                      )}
                    >
                      <span
                        className="size-3.5 shrink-0 rounded-[4px] border-2"
                        style={{borderColor: color, backgroundColor: isOn ? color : 'transparent'}}
                      />
                      <span className="truncate">{name}</span>
                    </Button>
                  )
                })}
              </CardContent>
            </Card>
          )}

          <Card className="py-0">
            <CardContent className="space-y-1 p-3">
              <div className="flex items-center justify-between px-2 pb-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Types</p>
                <Link to="/settings/calendar" className="text-xs text-muted-foreground hover:text-foreground">
                  Manage
                </Link>
              </div>
              {eventTypes.length === 0 ? (
                <p className="px-2 pb-1 text-sm text-muted-foreground">
                  No event types yet.{' '}
                  <Link to="/settings/calendar" className="underline">
                    Set them up
                  </Link>{' '}
                  to colour events by Out, Youth and so on.
                </p>
              ) : (
                [
                  ...eventTypes.map((t) => ({key: String(t.id), name: t.name, color: t.color})),
                  {key: NO_TYPE, name: 'No type', color: FALLBACK_COLOR},
                ].map(({key, name, color}) => {
                  const isOn = !hiddenTypes.has(key)
                  return (
                    <Button
                      key={key}
                      variant="ghost"
                      size="sm"
                      aria-pressed={isOn}
                      onClick={() => toggleType(key)}
                      className={cn('w-full justify-start gap-2.5', !isOn && 'text-muted-foreground')}
                    >
                      <span
                        className="size-3.5 shrink-0 rounded-full border-2"
                        style={{borderColor: color, backgroundColor: isOn ? color : 'transparent'}}
                      />
                      <span className="truncate">{name}</span>
                    </Button>
                  )
                })
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      <RsvpListCreateDialog
        open={rsvpFromEvent !== null}
        onOpenChange={(o) => {
          if (!o) setRsvpFromEvent(null)
        }}
        prefillCalendarEventUid={rsvpFromEvent?.eventUid}
        prefillName={rsvpFromEvent?.title}
      />
    </div>
  )
}

function EventRow({
  event,
  color,
  eventType,
  eventTypes,
  showCalendarName,
  onPickType,
  onStartRsvp,
}: {
  event: CalendarEvent
  color: string
  eventType: EventType | undefined
  eventTypes: EventType[]
  showCalendarName: boolean
  onPickType: (typeId: number | null | 'auto') => void
  onStartRsvp: () => void
}) {
  const firstLineLocation = event.location ? event.location.split('\n')[0] : null
  return (
    <li
      className="flex items-center gap-3 rounded-lg border border-l-4 bg-background/40 px-3 py-2.5"
      style={{borderLeftColor: color}}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{event.title || '(No title)'}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="size-3 shrink-0" />
            {formatWhen(event)}
          </span>
          {firstLineLocation && (
            <span className="flex min-w-0 items-center gap-1">
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">{firstLineLocation}</span>
            </span>
          )}
          {event.recurring && (
            <span className="flex items-center gap-1">
              <Repeat className="size-3 shrink-0" />
              Repeats
            </span>
          )}
          {showCalendarName && <span>{event.calendarName}</span>}
        </div>
      </div>
      {eventTypes.length > 0 && (
        <TypePicker event={event} eventType={eventType} eventTypes={eventTypes} onPick={onPickType} />
      )}
      {/* RSVP lists link to synced events; a Calendar Print Event has no event in Calendar.app. */}
      {!event.recurring && event.source === 'calendar' && (
        <Button
          variant="ghost"
          size="xs"
          className="shrink-0 text-muted-foreground"
          onClick={onStartRsvp}
          title="Start an RSVP list for this event"
        >
          <ClipboardList />
          <span className="hidden sm:inline">RSVP list</span>
        </Button>
      )}
    </li>
  )
}

/** The type chip on an event: shows its type and opens a menu to pick another or go back to title words. */
function TypePicker({
  event,
  eventType,
  eventTypes,
  onPick,
}: {
  event: CalendarEvent
  eventType: EventType | undefined
  eventTypes: EventType[]
  onPick: (typeId: number | null | 'auto') => void
}) {
  // The current type is ticked; a hand-picked "No type" ticks No type.
  const value = eventType ? String(eventType.id) : event.typeSource === 'picked' ? NO_TYPE : ''
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          className={cn('shrink-0', !eventType && 'text-muted-foreground')}
          title={event.recurring ? 'Event type (applies to every time it repeats)' : 'Event type'}
        >
          {eventType ? <span className="size-2 rounded-full" style={{backgroundColor: eventType.color}} /> : <Tag />}
          <span className={cn(!eventType && 'hidden sm:inline')}>{eventType?.name ?? 'Set type'}</span>
          <ChevronDown className="size-3 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {event.typeSource === 'keyword'
            ? 'Set by a word in the title'
            : event.typeSource === 'picked'
              ? 'Picked by hand'
              : 'No title word matched'}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onPick(v === NO_TYPE ? null : Number(v))}>
          {eventTypes.map((t) => (
            <DropdownMenuRadioItem key={t.id} value={String(t.id)}>
              <span className="size-2 shrink-0 rounded-full" style={{backgroundColor: t.color}} />
              {t.name}
            </DropdownMenuRadioItem>
          ))}
          <DropdownMenuRadioItem value={NO_TYPE}>No type</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        {event.typeSource === 'picked' && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onPick('auto')}>Go back to title words</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function EmptyState({
  title,
  body,
  action,
  tone,
}: {
  title: string
  body: string
  action: React.ReactNode
  tone?: 'destructive'
}) {
  return (
    <Card>
      <CardContent className="py-12 text-center space-y-3">
        <CalendarIcon className="h-10 w-10 text-muted-foreground mx-auto" />
        <p className={cn('text-sm font-medium', tone === 'destructive' && 'text-destructive')}>{title}</p>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto">{body}</p>
        <div className="pt-2">{action}</div>
      </CardContent>
    </Card>
  )
}
