import {SpecialMusicHistoryControls} from '@/components/specials/history-controls'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {MultiSelect} from '@/components/ui/multi-select'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {useServiceTimes} from '@/hooks/use-service-times'
import {formatDate} from '@/lib/date'
import {specialsQueries} from '@/lib/queries/specials'
import {
  SPECIAL_STATUS_LABELS,
  SPECIAL_TYPE_LABELS,
  type Special,
  type SpecialStatus,
  type SpecialType,
  parseGuestPerformers,
  performerDisplayName,
} from '@/lib/specials-api'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useQuery} from '@tanstack/react-query'
import {Link, useNavigate} from '@tanstack/react-router'
import {FileText, Music, Plus, Video} from 'lucide-react'

const STATUS_OPTIONS: {value: SpecialStatus; label: string}[] = (
  Object.keys(SPECIAL_STATUS_LABELS) as SpecialStatus[]
).map((v) => ({value: v, label: SPECIAL_STATUS_LABELS[v]}))

const TYPE_OPTIONS: {value: SpecialType; label: string}[] = (Object.keys(SPECIAL_TYPE_LABELS) as SpecialType[]).map(
  (v) => ({value: v, label: SPECIAL_TYPE_LABELS[v]}),
)

const STATUS_STYLE: Record<SpecialStatus, string> = {
  needs_review: 'bg-yellow-100 text-yellow-900 dark:bg-yellow-900 dark:text-yellow-100',
  will_perform: 'bg-blue-100 text-blue-900 dark:bg-blue-900 dark:text-blue-100',
  performed: 'bg-green-100 text-green-900 dark:bg-green-900 dark:text-green-100',
}

function formatPerformers(s: Special): string {
  const linked = s.performers.map(performerDisplayName)
  const guests = parseGuestPerformers(s.guestPerformers)
  return [...linked, ...guests.map((g) => `${g} (guest)`)].join(', ') || '—'
}

const column = dataTableColumns<Special>()

export function SpecialsListPage() {
  const navigate = useNavigate()
  const serviceTimes = useServiceTimes()
  const [statuses, setStatuses] = usePersistedState<SpecialStatus[]>('specials.filter.status', [])
  // Filter values are service_times ids now, so the old persisted enum
  // strings are dropped by the Number() coercion below.
  const [services, setServices] = usePersistedState<string[]>('specials.filter.service', [])
  const [types, setTypes] = usePersistedState<SpecialType[]>('specials.filter.type', [])
  const [search, setSearch] = usePersistedState('specials.filter.q', '')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 200})

  const serviceTimeIds = services.map(Number).filter(Number.isInteger)
  const serviceOptions = serviceTimes.active.map((st) => ({value: String(st.id), label: st.name}))

  const {data, isLoading} = useQuery(
    specialsQueries.list({
      status: statuses.length > 0 ? statuses : undefined,
      serviceTimeIds: serviceTimeIds.length > 0 ? serviceTimeIds : undefined,
      type: types.length > 0 ? types : undefined,
      q: debouncedSearch || undefined,
    }),
  )

  const rows = data ?? []

  const columns = column.columns([
    column.display({
      id: 'date',
      header: 'Date',
      meta: {cellClassName: 'whitespace-nowrap'},
      cell: ({row}) => formatDate(row.original.date),
    }),
    column.display({
      id: 'service',
      header: 'Service',
      meta: {cellClassName: 'whitespace-nowrap'},
      cell: ({row}) => serviceTimes.label(row.original.serviceTimeId, row.original.serviceLabel),
    }),
    column.display({
      id: 'song',
      header: 'Song',
      cell: ({row}) => (
        <Link to="/music/specials/$id" params={{id: String(row.original.id)}} className="hover:underline">
          {row.original.songTitle}
        </Link>
      ),
    }),
    column.display({
      id: 'performers',
      header: 'Performers',
      meta: {cellClassName: 'max-w-xs truncate'},
      cell: ({row}) => {
        const performers = formatPerformers(row.original)
        return <span title={performers}>{performers}</span>
      },
    }),
    column.display({id: 'type', header: 'Type', cell: ({row}) => SPECIAL_TYPE_LABELS[row.original.type]}),
    column.display({
      id: 'status',
      header: 'Status',
      cell: ({row}) => (
        <Badge className={STATUS_STYLE[row.original.status]}>{SPECIAL_STATUS_LABELS[row.original.status]}</Badge>
      ),
    }),
    column.display({
      id: 'media',
      header: 'Media',
      cell: ({row}) => (
        <div className="flex gap-2 text-muted-foreground">
          {row.original.youtubeUrl ? <Video className="h-4 w-4 text-red-600" /> : null}
          {row.original.sheetMusicPath ? <FileText className="h-4 w-4 text-blue-600" /> : null}
        </div>
      ),
    }),
  ])

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-6xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Music className="h-6 w-6" />
            Specials
          </h1>
          <p className="text-sm text-muted-foreground">Special music performed at services.</p>
        </div>
        <div className="flex items-center gap-2">
          <SpecialMusicHistoryControls />
          <Button onClick={() => navigate({to: '/music/specials/new'})}>
            <Plus className="h-4 w-4 mr-1" /> New Special
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-4 gap-3">
          <SearchInput
            placeholder="Search song or performer..."
            value={search}
            onChange={(v) => setSearch(v)}
            className="md:col-span-1"
          />
          <MultiSelect
            value={statuses}
            onValueChange={(v) => setStatuses(v as SpecialStatus[])}
            options={STATUS_OPTIONS}
            placeholder="Status"
          />
          <MultiSelect
            value={services}
            onValueChange={(v) => setServices(v)}
            options={serviceOptions}
            placeholder="Service"
          />
          <MultiSelect
            value={types}
            onValueChange={(v) => setTypes(v as SpecialType[])}
            options={TYPE_OPTIONS}
            placeholder="Type"
          />
        </CardContent>
      </Card>

      {isLoading ? (
        <PageSpinner />
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No specials found. Click <span className="font-medium">+ New Special</span> to add one.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <DataTable
            data={rows}
            columns={columns}
            getRowId={(s) => String(s.id)}
            onRowClick={(s) => navigate({to: '/music/specials/$id', params: {id: String(s.id)}})}
          />
        </Card>
      )}
    </div>
  )
}
