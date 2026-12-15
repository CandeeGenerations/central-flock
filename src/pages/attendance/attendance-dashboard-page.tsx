import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {type DateRange, DateRangePicker} from '@/components/ui/date-range-picker'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {InlineSpinner} from '@/components/ui/spinner'
import {useTablePaging} from '@/hooks/use-table-paging'
import {type Metric, type RecordEdit, type ServiceRecordRow, updateRecord} from '@/lib/attendance-api'
import {linreg} from '@/lib/chart-math'
import {formatDate} from '@/lib/date'
import {attendanceQueries} from '@/lib/queries/attendance'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Church, History, Pencil, TrendingDown, TrendingUp} from 'lucide-react'
import {useMemo, useState} from 'react'
import {Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts'
import {toast} from 'sonner'
import {z} from 'zod'

const METRIC_LABELS: Record<Metric, string> = {attendance: 'Attendance', streaming: 'Streaming', total: 'Total'}

const pad2 = (n: number) => String(n).padStart(2, '0')

function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}
function startOfYearIso(): string {
  return `${new Date().getFullYear()}-01-01`
}

// The Sunday that opens the week a date falls in. Bucketing on this is what
// merges Sunday morning/evening and the following Wednesday into one point.
function weekStartIso(iso: string): string {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() - d.getDay())
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}
function formatWeekLabel(iso: string): string {
  const d = new Date(iso + 'T12:00:00')
  return d.toLocaleDateString('en-US', {month: 'short', day: 'numeric'})
}

// Sum each week's service records into a single point, ascending by week.
function toWeekly(points: {date: string; value: number}[]): {week: string; value: number}[] {
  const byWeek = new Map<string, number>()
  for (const p of points) {
    const w = weekStartIso(p.date)
    byWeek.set(w, (byWeek.get(w) ?? 0) + p.value)
  }
  return [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, value]) => ({week, value}))
}

function shiftYear(iso: string, years: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${y + years}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function AttendanceDashboardPage() {
  const [metric, setMetric] = useState<Metric>('attendance')
  const [serviceTimeId, setServiceTimeId] = useState<string>('all')
  const [range, setRange] = useState<DateRange>(() => ({from: startOfYearIso(), to: todayIso()}))
  const {from, to} = range
  const [yoy, setYoy] = useState(false)

  const {data: serviceTimes} = useQuery(attendanceQueries.serviceTimes(true))

  const {data: series} = useQuery(attendanceQueries.series(metric, serviceTimeId, from, to))
  const {data: prevSeries} = useQuery({
    ...attendanceQueries.series(metric, serviceTimeId, shiftYear(from, -1), shiftYear(to, -1)),
    enabled: yoy,
  })
  const {data: summary} = useQuery(attendanceQueries.summary(serviceTimeId))

  const {chartData, delta} = useMemo(() => {
    const pts = toWeekly(series?.points ?? [])
    const y = pts.map((p) => p.value)
    const {slope, intercept} = linreg(y)
    const prev = toWeekly(prevSeries?.points ?? [])
    const data = pts.map((p, i) => ({
      date: formatWeekLabel(p.week),
      value: p.value,
      trend: Math.round((intercept + slope * i) * 10) / 10,
      prev: yoy ? (prev[i]?.value ?? null) : null,
    }))
    const fittedStart = intercept
    const fittedEnd = intercept + slope * Math.max(0, y.length - 1)
    const pct = fittedStart > 0 ? Math.round(((fittedEnd - fittedStart) / fittedStart) * 100) : 0
    return {chartData: data, delta: {pct, up: fittedEnd >= fittedStart, count: y.length}}
  }, [series, prevSeries, yoy])

  const metricSummary = summary?.metrics[metric]

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <Church className="h-6 w-6" />
          <h2 className="text-2xl font-bold">Main Services</h2>
        </div>
      </div>

      {/* Filters */}
      <Card size="sm">
        <CardContent className="flex flex-wrap items-end gap-3 py-4">
          <div className="space-y-1.5">
            <Label>Metric</Label>
            <Select value={metric} onValueChange={(v) => setMetric(v as Metric)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="attendance">Attendance</SelectItem>
                <SelectItem value="streaming">Streaming</SelectItem>
                <SelectItem value="total">Total</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Service Time</Label>
            <Select value={serviceTimeId} onValueChange={setServiceTimeId}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All combined</SelectItem>
                {(serviceTimes ?? []).map((st) => (
                  <SelectItem key={st.id} value={String(st.id)}>
                    {st.name}
                    {st.active ? '' : ' (retired)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Date Range</Label>
            <DateRangePicker value={range} onChange={setRange} className="w-60" />
          </div>
          <Button variant={yoy ? 'default' : 'outline'} onClick={() => setYoy((v) => !v)}>
            vs Last Year
          </Button>
        </CardContent>
      </Card>

      {/* Tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile
          label="This Month"
          value={metricSummary?.month.total}
          sub={`avg ${(metricSummary?.month.avg ?? 0).toLocaleString()}`}
        />
        <Tile label="This Month · services" value={metricSummary?.month.count} />
        <Tile
          label="This Year"
          value={metricSummary?.year.total}
          sub={`avg ${(metricSummary?.year.avg ?? 0).toLocaleString()}`}
        />
        <Tile label="This Year · services" value={metricSummary?.year.count} />
      </div>

      {/* Chart */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>
            {METRIC_LABELS[metric]} by week
            {serviceTimeId !== 'all' && serviceTimes
              ? ` · ${serviceTimes.find((s) => String(s.id) === serviceTimeId)?.name ?? ''}`
              : ' · all combined'}
          </CardTitle>
          {delta.count >= 2 && (
            <div
              className={`flex items-center gap-1 text-sm font-semibold ${delta.up ? 'text-green-600' : 'text-red-600'}`}
            >
              {delta.up ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
              {delta.up ? '▲' : '▼'} {delta.pct >= 0 ? '+' : ''}
              {delta.pct}% over range
            </div>
          )}
        </CardHeader>
        <CardContent>
          {chartData.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No data for this range.</p>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <ComposedChart data={chartData}>
                <defs>
                  {/* Fades the fill to fully transparent so the card surface, in
                      either theme, shows through the tail of the area. */}
                  <linearGradient id="attendance-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="date"
                  tick={{fontSize: 11, fill: 'var(--muted-foreground)'}}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={40}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{fontSize: 12, fill: 'var(--muted-foreground)'}}
                  width={35}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  content={({active, payload, label}) => {
                    if (!active || !payload?.length) return null
                    return (
                      <div className="rounded-lg border bg-card px-3 py-2 shadow-md">
                        <p className="text-sm font-medium mb-1">Week of {label}</p>
                        {payload
                          .filter((e) => e.value != null)
                          .map((e) => (
                            <p key={e.name} className="text-xs text-muted-foreground">
                              <span
                                className="inline-block w-2 h-2 rounded-full mr-1.5"
                                style={{backgroundColor: e.color}}
                              />
                              {e.name}: <span className="font-medium text-foreground">{e.value}</span>
                            </p>
                          ))}
                      </div>
                    )
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  name={METRIC_LABELS[metric]}
                  stroke="var(--primary)"
                  strokeWidth={2}
                  fill="url(#attendance-area)"
                  dot={false}
                  activeDot={{r: 4}}
                />
                <Line type="linear" dataKey="trend" name="Trend" stroke="#ef4444" strokeWidth={1.5} dot={false} />
                {yoy && (
                  <Line
                    type="monotone"
                    dataKey="prev"
                    name="Last year"
                    stroke="#3b82f6"
                    strokeWidth={1.5}
                    dot={false}
                    connectNulls
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <RecordsTable serviceTimeId={serviceTimeId === 'all' ? null : Number(serviceTimeId)} from={from} to={to} />
    </div>
  )
}

function Tile({label, value, sub}: {label: string; value: number | undefined; sub?: string}) {
  return (
    <Card size="sm">
      <CardContent className="py-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="text-3xl font-bold tabular-nums">{value?.toLocaleString() ?? '—'}</p>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  )
}

function RecordsTable({serviceTimeId, from, to}: {serviceTimeId: number | null; from: string; to: string}) {
  const qc = useQueryClient()
  const {data: records} = useQuery(attendanceQueries.records(serviceTimeId, from, to))
  const [editing, setEditing] = useState<ServiceRecordRow | null>(null)
  const [historyRecord, setHistoryRecord] = useState<ServiceRecordRow | null>(null)
  const {setPage, paging} = useTablePaging('attendance-dashboard', 25)

  // A range change can leave the table on a page that no longer exists.
  const [lastRange, setLastRange] = useState(`${serviceTimeId}|${from}|${to}`)
  if (lastRange !== `${serviceTimeId}|${from}|${to}`) {
    setLastRange(`${serviceTimeId}|${from}|${to}`)
    setPage(1)
  }

  const mut = useMutation({
    mutationFn: (data: {id: number; attendance: number | null; streaming: number | null}) =>
      updateRecord(data.id, {attendance: data.attendance, streaming: data.streaming}),
    onSuccess: () => {
      qc.invalidateQueries({queryKey: queryKeys.attendanceRecords()})
      qc.invalidateQueries({queryKey: queryKeys.attendanceSeries()})
      qc.invalidateQueries({queryKey: queryKeys.attendanceSummary()})
      // The correction is logged as an Admin edit, so the record's history changes too.
      qc.invalidateQueries({queryKey: queryKeys.attendanceRecordHistory()})
      setEditing(null)
      toast.success('Record updated')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Update failed'),
  })

  const all = records ?? []
  const column = dataTableColumns<(typeof all)[number]>()
  const columns = column.columns([
    column.display({
      id: 'date',
      header: 'Date',
      meta: {cellClassName: 'whitespace-nowrap'},
      cell: ({row}) => {
        const r = row.original
        return formatDate(r.serviceDate)
      },
    }),
    column.display({
      id: 'service',
      header: 'Service',

      cell: ({row}) => {
        const r = row.original
        return r.serviceTimeName
      },
    }),
    column.display({
      id: 'attendance',
      header: 'Attendance',
      meta: {headerClassName: 'text-right', cellClassName: 'text-right'},
      cell: ({row}) => {
        const r = row.original
        return r.attendance ?? '—'
      },
    }),
    column.display({
      id: 'streaming',
      header: 'Streaming',
      meta: {headerClassName: 'text-right', cellClassName: 'text-right'},
      cell: ({row}) => {
        const r = row.original
        return r.streaming ?? '—'
      },
    }),
    column.display({
      id: 'total',
      header: 'Total',
      meta: {headerClassName: 'text-right', cellClassName: 'text-right font-medium'},
      cell: ({row}) => {
        const r = row.original
        return (r.attendance ?? 0) + (r.streaming ?? 0)
      },
    }),
    column.display({
      id: 'enteredBy',
      header: 'Entered by',
      meta: {cellClassName: 'text-muted-foreground'},
      cell: ({row}) => {
        const r = row.original
        return r.enteredBy ?? 'Imported'
      },
    }),
    column.display({
      id: 'col6',
      header: '',
      meta: {headerClassName: 'w-20'},
      cell: ({row}) => {
        const r = row.original
        return (
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" title="History" onClick={() => setHistoryRecord(r)}>
              <History className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" title="Edit" onClick={() => setEditing(r)}>
              <Pencil className="h-4 w-4" />
            </Button>
          </div>
        )
      },
    }),
  ])

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-base">Recent records</CardTitle>
      </CardHeader>
      <DataTable
        containerClassName="overflow-x-auto border-t"
        paging={{...paging, noun: 'records'}}
        data={all}
        columns={columns}
        getRowId={(r) => String(r.id)}
        emptyMessage="No records in this range."
      />
      <EditRecordDialog
        record={editing}
        pending={mut.isPending}
        onClose={() => setEditing(null)}
        onSave={(d) => mut.mutate(d)}
      />
      <HistoryDialog record={historyRecord} onClose={() => setHistoryRecord(null)} />
    </Card>
  )
}

function HistoryDialog({record, onClose}: {record: ServiceRecordRow | null; onClose: () => void}) {
  const {data: edits, isLoading} = useQuery({
    ...attendanceQueries.recordHistory(record?.id ?? 0),
    enabled: !!record,
  })
  return (
    <Dialog open={!!record} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            History · {record?.serviceTimeName} · {record ? formatDate(record.serviceDate) : ''}
          </DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <InlineSpinner className="p-0 py-4" />
        ) : (edits ?? []).length === 0 ? (
          <p className="text-muted-foreground py-4">No edit history (imported record).</p>
        ) : (
          <div className="max-h-96 overflow-y-auto divide-y">
            {(edits ?? []).map((e: RecordEdit) => (
              <div key={e.id} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <span className="font-medium">{e.recorderName}</span>
                  <span className="text-muted-foreground"> · {e.createdAt}</span>
                </div>
                <div className="text-muted-foreground tabular-nums">
                  {e.kind === 'tally' && e.adjustment !== null && (
                    <span className="mr-2 font-medium text-foreground">
                      {e.adjustment > 0 ? `+${e.adjustment}` : e.adjustment} →
                    </span>
                  )}
                  A {e.attendance ?? '—'} · S {e.streaming ?? '—'}
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

const countOrBlank = z.string().trim().regex(/^\d*$/, 'Enter a whole number, or leave it blank')
const recordSchema = z.object({attendance: countOrBlank, streaming: countOrBlank})

function EditRecordDialog(props: {
  record: ServiceRecordRow | null
  pending: boolean
  onClose: () => void
  onSave: (d: {id: number; attendance: number | null; streaming: number | null}) => void
}) {
  const {record, onClose} = props
  return (
    <Dialog open={!!record} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {record?.serviceTimeName} · {record ? formatDate(record.serviceDate) : ''}
          </DialogTitle>
        </DialogHeader>
        {record ? <EditRecordForm key={record.id} {...props} record={record} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function EditRecordForm({
  record,
  pending,
  onClose,
  onSave,
}: React.ComponentProps<typeof EditRecordDialog> & {record: ServiceRecordRow}) {
  const parse = (v: string) => (v.trim() === '' ? null : Number(v))
  const form = useAppForm({
    defaultValues: {
      attendance: record.attendance == null ? '' : String(record.attendance),
      streaming: record.streaming == null ? '' : String(record.streaming),
    },
    validators: {onChange: recordSchema},
    onSubmit: ({value}) =>
      onSave({id: record.id, attendance: parse(value.attendance), streaming: parse(value.streaming)}),
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="space-y-4">
        <form.AppField name="attendance">
          {(f) => <f.TextField id="ed-att" label="Attendance" inputMode="numeric" placeholder="blank = not recorded" />}
        </form.AppField>
        <form.AppField name="streaming">
          {(f) => <f.TextField id="ed-strm" label="Streaming" inputMode="numeric" placeholder="blank = not recorded" />}
        </form.AppField>
      </div>
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton disabled={pending}>Save</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
