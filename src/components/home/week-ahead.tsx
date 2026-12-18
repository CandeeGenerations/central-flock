import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {InlineSpinner} from '@/components/ui/spinner'
import type {WeekAhead as WeekAheadData, WeekAheadService} from '@/lib/api'
import {parseUTC} from '@/lib/date'
import {homeQueries} from '@/lib/queries/home'
import {cn} from '@/lib/utils'
import {useQuery} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {AlertTriangle, Baby, Cake, CalendarDays, ChevronLeft, ChevronRight, Heart, Mic, Music, Send} from 'lucide-react'
import {type ReactNode, useState} from 'react'

// Home's Week Ahead (CONTEXT.md → Week Ahead): the next seven days from today, grouped by day, with
// empty days hidden. Each service shows its songs, its Special (kind and performers, never the song)
// and its nursery together, and says so when a piece is missing; a service drops off once it starts.

const SPECIAL_KIND: Record<string, string> = {
  solo: 'Solo',
  duet: 'Duet',
  trio: 'Trio',
  group: 'Group',
  instrumental: 'Instrumental',
  other: 'Special',
}

function localIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return localIso(new Date(y, m - 1, d + days))
}

function dayHeading(iso: string, today: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const label = new Date(y, m - 1, d).toLocaleDateString('en-US', {weekday: 'long', month: 'short', day: 'numeric'})
  if (iso === today) return `Today · ${label}`
  if (iso === addDays(today, 1)) return `Tomorrow · ${label}`
  return label
}

function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {month: 'short', day: 'numeric'})
}

function formatHHmm(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const ampm = h < 12 ? 'AM' : 'PM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}${m > 0 ? `:${String(m).padStart(2, '0')}` : ''} ${ampm}`
}

function formatInstant(iso: string): string {
  const d = parseUTC(iso)
  return formatHHmm(`${d.getHours()}:${d.getMinutes()}`)
}

type DayItem =
  | {kind: 'service'; sort: string; service: WeekAheadService}
  | {kind: 'event'; sort: string; event: WeekAheadData['events'][number]}
  | {kind: 'message'; sort: string; message: WeekAheadData['scheduledMessages'][number]}
  | {kind: 'celebration'; sort: string; celebration: WeekAheadData['celebrations'][number]}

export function groupByDay(data: WeekAheadData, today: string, nowHHmm: string): Map<string, DayItem[]> {
  const byDay = new Map<string, DayItem[]>(data.days.map((d) => [d, []]))
  const push = (date: string, item: DayItem) => byDay.get(date)?.push(item)
  for (const c of data.celebrations) push(c.date, {kind: 'celebration', sort: '00:00', celebration: c})
  for (const service of data.services) {
    // A service drops off once it has started.
    if (service.date === today && service.time && service.time <= nowHHmm) continue
    push(service.date, {kind: 'service', sort: service.time ?? '99:99', service})
  }
  // A church calendar event for one of the day's services (Sunday Evening Church) is covered by the service
  // card: it is hidden when it starts at the service's time or its title names the service.
  const serviceSlots = new Set(data.services.filter((s) => s.time).map((s) => `${s.date} ${s.time}`))
  const serviceNames = new Map<string, string[]>()
  for (const s of data.services) {
    const name = s.name.trim().toLowerCase()
    // 'Service' is the server's placeholder for an unnamed service: it would match "Memorial Service".
    if (name && name !== 'service') serviceNames.set(s.date, [...(serviceNames.get(s.date) ?? []), name])
  }
  for (const event of data.events) {
    const d = parseUTC(event.startDate)
    const time = event.allDay
      ? '00:01'
      : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    // An all-day event is stored at UTC midnight: its date is the UTC date, not the local one.
    const date = event.allDay ? event.startDate.slice(0, 10) : localIso(d)
    const title = ` ${event.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `
    if (!event.allDay && serviceSlots.has(`${date} ${time}`)) continue
    if (serviceNames.get(date)?.some((name) => title.includes(` ${name.replace(/[^a-z0-9]+/g, ' ').trim()} `))) continue
    push(date, {kind: 'event', sort: time, event})
  }
  for (const message of data.scheduledMessages) {
    const d = parseUTC(message.scheduledAt)
    push(localIso(d), {
      kind: 'message',
      sort: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
      message,
    })
  }
  for (const items of byDay.values()) items.sort((a, b) => a.sort.localeCompare(b.sort))
  return byDay
}

export function WeekAhead() {
  const [weekOffset, setWeekOffset] = useState(0)
  const now = new Date()
  const today = localIso(now)
  const start = addDays(today, weekOffset * 7)
  const {data, isLoading} = useQuery({...homeQueries.weekAhead(start), refetchInterval: 5 * 60 * 1000})
  const nowHHmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  const days = data ? [...groupByDay(data, today, nowHHmm)].filter(([, items]) => items.length > 0) : []

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          {weekOffset === 0 ? 'Week Ahead' : `${shortDate(start)} – ${shortDate(addDays(start, 6))}`}
        </CardTitle>
        <div className="flex items-center gap-1">
          {weekOffset > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setWeekOffset((w) => w - 1)}>
              <ChevronLeft className="h-4 w-4 mr-1" />
              {weekOffset === 1 ? 'This week' : 'Back'}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => setWeekOffset((w) => w + 1)}>
            Next week
            <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading || !data ? (
          <InlineSpinner className="justify-center p-0 py-6 text-sm" />
        ) : days.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nothing on these seven days.</p>
        ) : (
          <div className="space-y-5">
            {days.map(([date, items]) => (
              <section key={date}>
                <h3
                  className={cn(
                    'mb-1.5 text-xs font-semibold uppercase tracking-wider',
                    date === today ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {dayHeading(date, today)}
                </h3>
                <div className="space-y-1">
                  {items.map((item, i) => (
                    <DayRow key={`${item.kind}-${i}`} item={item} calendarColors={data.calendarColors} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

const rowClass = 'flex items-center gap-3 rounded-md px-3 py-2 hover:bg-muted/50 transition-colors'

function DayRow({item, calendarColors}: {item: DayItem; calendarColors: Record<string, string>}) {
  switch (item.kind) {
    case 'service':
      return <ServiceBlock service={item.service} />
    case 'event':
      return (
        <Link to="/calendar" className={rowClass}>
          <span
            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
            style={{
              // An Event Type's colour wins (Settings → Calendar → Event Types), as on Upcoming Events.
              backgroundColor:
                item.event.typeColor ??
                (item.event.recurring ? '#9CA3AF' : (calendarColors[item.event.calendarName] ?? '#6B7280')),
            }}
          />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.event.title || '(No title)'}</span>
          {item.event.typeName && (
            <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{item.event.typeName}</span>
          )}
          <span className="shrink-0 text-xs text-muted-foreground">
            {item.event.allDay ? 'All day' : formatInstant(item.event.startDate)}
          </span>
        </Link>
      )
    case 'message':
      return (
        <Link to="/messages" search={{tab: 'scheduled'}} className={rowClass}>
          <Send className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-sm">
            Scheduled message · {item.message.totalRecipients} recipient
            {item.message.totalRecipients !== 1 ? 's' : ''}
            {item.message.preview && <span className="text-muted-foreground"> · {item.message.preview}</span>}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">{formatInstant(item.message.scheduledAt)}</span>
        </Link>
      )
    case 'celebration': {
      const c = item.celebration
      const Icon = c.kind === 'birthday' ? Cake : Heart
      const detail =
        c.kind === 'birthday'
          ? c.count
            ? `turns ${c.count}`
            : 'birthday'
          : c.count
            ? `${c.count} year${c.count !== 1 ? 's' : ''} married`
            : 'anniversary'
      return (
        <Link to="/people/$id" params={{id: String(c.personId)}} className={rowClass}>
          <Icon className={cn('h-3.5 w-3.5 shrink-0', c.kind === 'birthday' ? 'text-pink-500' : 'text-red-500')} />
          <span className="min-w-0 flex-1 truncate text-sm">
            <span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{detail}</span>
          </span>
        </Link>
      )
    }
  }
}

function ServiceBlock({service}: {service: WeekAheadService}) {
  const title = (
    <span className="text-sm font-semibold">
      {service.name}
      {service.time && <span className="font-normal text-muted-foreground"> · {formatHHmm(service.time)}</span>}
    </span>
  )
  // The whole card opens the service (its Service Order, else its week's Music Schedule): the title's
  // link stretches over the card, and the song, Special and nursery links sit above it.
  const cardLink = 'block after:absolute after:inset-0 after:rounded-md'
  return (
    <div className="relative rounded-md border px-3 py-2 space-y-1 transition-colors hover:bg-muted/40">
      {service.musicScheduleId && service.musicServiceId ? (
        <Link
          to="/schedules/music/$id/service/$serviceId"
          params={{id: String(service.musicScheduleId), serviceId: String(service.musicServiceId)}}
          className={cardLink}
        >
          {title}
        </Link>
      ) : service.musicScheduleId ? (
        <Link to="/schedules/music/$id" params={{id: String(service.musicScheduleId)}} className={cardLink}>
          {title}
        </Link>
      ) : (
        title
      )}
      {/* Above the stretched link: a click on plain text falls through to the card, a link takes its own. */}
      <div className="relative z-10 space-y-1 pointer-events-none [&_a]:pointer-events-auto">
        {!service.meeting ? (
          <p className="text-xs text-muted-foreground">Not meeting this week</p>
        ) : (
          <>
            <ServiceLine icon={Music}>
              {service.songs === null ? (
                <Link to="/schedules/music" className="text-muted-foreground hover:underline underline-offset-2">
                  No Music Schedule yet
                </Link>
              ) : service.songs.length === 0 ? (
                <span className="text-muted-foreground">No songs yet</span>
              ) : (
                service.songs.map((song, i) => (
                  <span key={i}>
                    {i > 0 && <span className="text-muted-foreground"> · </span>}
                    {song.ref && <span className="text-muted-foreground">{song.ref} </span>}
                    {song.title}
                  </span>
                ))
              )}
            </ServiceLine>
            {service.special && (
              <ServiceLine icon={Mic}>
                <Link
                  to="/special-music/$id"
                  params={{id: String(service.special.scheduleId)}}
                  className="hover:underline underline-offset-2"
                >
                  {SPECIAL_KIND[service.special.type] ?? 'Special'}
                  {service.special.performers.length > 0 && (
                    <span className="text-muted-foreground"> · {service.special.performers.join(', ')}</span>
                  )}
                </Link>
                {service.special.doubleBooked && (
                  <span className="ml-1.5 inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-3 w-3" />
                    Double Booking
                  </span>
                )}
              </ServiceLine>
            )}
            {service.hasNursery && (
              <ServiceLine icon={Baby}>
                {service.nursery && service.nursery.workers.length > 0 ? (
                  <Link
                    to="/nursery/$id"
                    params={{id: String(service.nursery.scheduleId)}}
                    className="hover:underline underline-offset-2"
                  >
                    {service.nursery.workers.join(', ')}
                  </Link>
                ) : (
                  <Link to="/nursery" className="text-muted-foreground hover:underline underline-offset-2">
                    No nursery set
                  </Link>
                )}
              </ServiceLine>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function ServiceLine({icon: Icon, children}: {icon: typeof Music; children: ReactNode}) {
  return (
    <p className="flex items-start gap-2 text-xs leading-relaxed">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}
