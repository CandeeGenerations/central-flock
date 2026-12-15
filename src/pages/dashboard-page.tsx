import {DeferredChart} from '@/components/deferred-chart'
import {HotkeyLabel} from '@/components/hotkey-label'
import {Button} from '@/components/ui/button'
import {Card, CardAction, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {DATE_RANGE_PRESETS, DateRangePicker, type DateRange as PickedRange} from '@/components/ui/date-range-picker'
import {PageSpinner} from '@/components/ui/spinner'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {homeQueries} from '@/lib/queries/home'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {useQuery} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {
  BarChart2,
  CalendarClock,
  CheckSquare,
  FileText,
  FolderOpen,
  MessageSquare,
  Plus,
  Send,
  TrendingUp,
  Users,
} from 'lucide-react'
import type {LucideIcon} from 'lucide-react'
import {useMemo} from 'react'
import {Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts'

const DONUT_COLORS = {
  sent: '#22c55e',
  failed: '#ef4444',
  skipped: '#eab308',
}

const PEOPLE_COLORS = {
  active: '#4f46e5',
  inactive: '#a5b4fc',
  doNotContact: '#ef4444',
}

const DEFAULT_RANGE_PRESET = 'Last 12 months'

/** The picker's range is inclusive; the stats query wants the day after `to`. */
function dayAfter(iso: string): string {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function DashboardPage() {
  // A preset is saved by name so "Last 12 months" rolls forward; a picked range is saved as dates.
  const [savedRange, setSavedRange] = usePersistedState<{preset?: string} & Partial<PickedRange>>('dashboard.range', {
    preset: DEFAULT_RANGE_PRESET,
  })
  const range = useMemo<PickedRange>(() => {
    const preset = DATE_RANGE_PRESETS.find((p) => p.label === savedRange.preset)
    if (preset) return preset.range()
    if (savedRange.from && savedRange.to) return {from: savedRange.from, to: savedRange.to}
    return DATE_RANGE_PRESETS.find((p) => p.label === DEFAULT_RANGE_PRESET)!.range()
  }, [savedRange])
  const setRange = (next: PickedRange) => {
    const preset = DATE_RANGE_PRESETS.find((p) => {
      const r = p.range()
      return r.from === next.from && r.to === next.to
    })
    setSavedRange(preset ? {preset: preset.label} : next)
  }
  const chartParams = {from: range.from, to: dayAfter(range.to)}

  const {data: stats, isLoading} = useQuery(homeQueries.stats())

  const {data: overTime} = useQuery(homeQueries.statsOverTime(chartParams.from, chartParams.to))

  const {data: activeRsvpLists} = useQuery(rsvpQueries.lists(false))

  if (isLoading || !stats) return <PageSpinner />

  const {people, groups, messages, drafts} = stats
  const totalProcessed = messages.totalSent + messages.totalFailed + messages.totalSkipped
  const successRate = totalProcessed > 0 ? Math.round((messages.totalSent / totalProcessed) * 100) : 0
  const failedPct = totalProcessed > 0 ? Math.round((messages.totalFailed / totalProcessed) * 100) : 0
  const skippedPct = totalProcessed > 0 ? Math.round((messages.totalSkipped / totalProcessed) * 100) : 0

  const deliveryData = [
    {name: 'Sent', value: messages.totalSent, pct: successRate, color: DONUT_COLORS.sent},
    {name: 'Failed', value: messages.totalFailed, pct: failedPct, color: DONUT_COLORS.failed},
    {name: 'Skipped', value: messages.totalSkipped, pct: skippedPct, color: DONUT_COLORS.skipped},
  ]

  const peopleData = [
    {name: 'Active', value: people.active, color: PEOPLE_COLORS.active},
    {name: 'Inactive', value: people.inactive, color: PEOPLE_COLORS.inactive},
    {name: 'Do Not Contact', value: people.doNotContact, color: PEOPLE_COLORS.doNotContact},
  ]

  const peoplePcts = peopleData.map((d) => ({
    ...d,
    pct: people.total > 0 ? Math.round((d.value / people.total) * 100) : 0,
  }))

  const overTimeData = overTime?.data ?? []

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Dashboard</h2>
        <div className="hidden md:flex items-center gap-2">
          <Link to="/messages/compose">
            <Button size="sm">
              <MessageSquare className="h-4 w-4 mr-2" />
              Compose
              <kbd className="ml-2 pointer-events-none text-[10px] font-medium opacity-60 border rounded px-1 py-0.5">
                <HotkeyLabel hotkey="Mod+J" />
              </kbd>
            </Button>
          </Link>
          <Link to="/people" search={{add: 1}}>
            <Button size="sm" variant="outline">
              <Plus className="h-4 w-4 mr-2" />
              Add Person
              <kbd className="ml-2 pointer-events-none text-[10px] font-medium opacity-60 border rounded px-1 py-0.5">
                <HotkeyLabel hotkey="Mod+P" />
              </kbd>
            </Button>
          </Link>
        </div>
      </div>

      {/* Row 1 — Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Link to="/people">
          <StatCard label="People" value={people.total} icon={Users} />
        </Link>
        <Link to="/groups">
          <StatCard label="Groups" value={groups.total} icon={FolderOpen} />
        </Link>
        <Link to="/messages">
          <StatCard label="Messages Sent" value={messages.totalSent} icon={Send} />
        </Link>
        <Link to="/messages" search={{tab: 'scheduled'}}>
          <StatCard label="Scheduled" value={messages.scheduledMessages.length} icon={CalendarClock} />
        </Link>
        <Link to="/messages" search={{tab: 'drafts'}}>
          <StatCard label="Drafts" value={drafts.total} icon={FileText} />
        </Link>
      </div>

      {activeRsvpLists && activeRsvpLists.length > 0 && (
        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
              <CheckSquare className="h-4 w-4 shrink-0" />
              Active RSVPs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {activeRsvpLists.slice(0, 5).map((l) => (
              <Link
                key={l.id}
                to="/rsvp/$id"
                params={{id: String(l.id)}}
                className="flex items-center justify-between gap-3 px-2 py-1.5 -mx-2 rounded hover:bg-muted/60"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{l.name}</div>
                  <div className="text-xs text-muted-foreground">
                    Yes {l.counts.yes} · No {l.counts.no} · Maybe {l.counts.maybe} · No Response {l.counts.no_response}
                  </div>
                </div>
                <div className="text-sm tabular-nums whitespace-nowrap">{l.counts.expectedAttendees} expected</div>
              </Link>
            ))}
            {activeRsvpLists.length > 5 && (
              <Link to="/rsvp" className="text-xs text-muted-foreground hover:underline">
                + {activeRsvpLists.length - 5} more
              </Link>
            )}
          </CardContent>
        </Card>
      )}

      {/* Row 2 — Donut charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-muted-foreground" />
              Delivery Overview
            </CardTitle>
          </CardHeader>
          <CardContent>
            {totalProcessed === 0 ? (
              <p className="text-center text-muted-foreground py-8">No messages processed yet.</p>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="shrink-0">
                  <DeferredChart order={0} width={180} height={180}>
                    <ResponsiveContainer width={180} height={180}>
                      <PieChart>
                        <Pie
                          data={deliveryData}
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={80}
                          paddingAngle={2}
                          dataKey="value"
                          strokeWidth={0}
                        >
                          {deliveryData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          content={({active, payload}) => {
                            if (!active || !payload?.length) return null
                            const d = payload[0].payload
                            return (
                              <div className="rounded-lg border bg-card px-3 py-2 shadow-md text-sm">
                                <span className="font-medium">{d.name}</span>: {d.value} ({d.pct}%)
                              </div>
                            )
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </DeferredChart>
                </div>
                <div className="space-y-3">
                  {deliveryData.map((d) => (
                    <div key={d.name} className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{backgroundColor: d.color}} />
                      <span className="text-sm">
                        {d.name} &ndash; <span className="font-semibold">{d.pct}%</span>{' '}
                        <span className="text-muted-foreground">({d.value.toLocaleString()})</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              People Overview
            </CardTitle>
          </CardHeader>
          <CardContent>
            {people.total === 0 ? (
              <p className="text-center text-muted-foreground py-8">No people added yet.</p>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="shrink-0">
                  <DeferredChart order={1} width={180} height={180}>
                    <ResponsiveContainer width={180} height={180}>
                      <PieChart>
                        <Pie
                          data={peopleData}
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={80}
                          paddingAngle={2}
                          dataKey="value"
                          strokeWidth={0}
                        >
                          {peopleData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          content={({active, payload}) => {
                            if (!active || !payload?.length) return null
                            const d = payload[0].payload
                            return (
                              <div className="rounded-lg border bg-card px-3 py-2 shadow-md text-sm">
                                <span className="font-medium">{d.name}</span>: {d.value}
                              </div>
                            )
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </DeferredChart>
                </div>
                <div className="space-y-3">
                  {peoplePcts.map((d) => (
                    <div key={d.name} className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{backgroundColor: d.color}} />
                      <span className="text-sm">
                        {d.name} &ndash; <span className="font-semibold">{d.pct}%</span>{' '}
                        <span className="text-muted-foreground">({d.value.toLocaleString()})</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 3 — Messages Over Time (area chart with date picker) */}
      <Card>
        <CardHeader className="items-center">
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            Messages Over Time
          </CardTitle>
          <CardAction className="self-center">
            <DateRangePicker value={range} onChange={setRange} />
          </CardAction>
        </CardHeader>
        <CardContent>
          {overTimeData.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No message data for this period.</p>
          ) : (
            <DeferredChart order={2} height={250}>
              <ResponsiveContainer width="100%" height={250}>
                <AreaChart data={overTimeData}>
                  <defs>
                    <linearGradient id="sentGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tick={{fontSize: 11, fill: 'var(--muted-foreground)'}}
                    axisLine={{stroke: 'var(--border)'}}
                    tickLine={false}
                    padding={{left: 10, right: 10}}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{fontSize: 12, fill: 'var(--muted-foreground)'}}
                    axisLine={false}
                    tickLine={false}
                    width={35}
                  />
                  <Tooltip
                    content={({active, payload, label}) => {
                      if (!active || !payload?.length) return null
                      return (
                        <div className="rounded-lg border bg-card px-3 py-2 shadow-md">
                          <p className="text-sm font-medium mb-1">{label}</p>
                          {payload.map((entry) => (
                            <p key={entry.name} className="text-xs text-muted-foreground">
                              <span
                                className="inline-block w-2 h-2 rounded-full mr-1.5"
                                style={{backgroundColor: entry.color}}
                              />
                              {entry.name}: <span className="font-medium text-foreground">{entry.value}</span>
                            </p>
                          ))}
                        </div>
                      )
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="sent"
                    stroke="var(--primary)"
                    strokeWidth={2}
                    fill="url(#sentGradient)"
                    name="Sent"
                  />
                  <Area
                    type="monotone"
                    dataKey="failed"
                    stroke="var(--destructive)"
                    strokeWidth={2}
                    fill="transparent"
                    name="Failed"
                  />
                  <Area
                    type="monotone"
                    dataKey="skipped"
                    stroke="var(--muted-foreground)"
                    strokeWidth={2}
                    fill="transparent"
                    strokeDasharray="4 4"
                    name="Skipped"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </DeferredChart>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// Its caller wraps it in the Link to the list it counts.
function StatCard({label, value, icon: Icon}: {label: string; value: number; icon: LucideIcon}) {
  return (
    <Card size="sm" className="hover:bg-muted/50 transition-colors h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <Icon className="h-4 w-4 shrink-0" />
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <span className="text-3xl md:text-[28px] font-bold leading-none">{value.toLocaleString()}</span>
      </CardContent>
    </Card>
  )
}
