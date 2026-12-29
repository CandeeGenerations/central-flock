import {DevotionSwapDialog} from '@/components/devotions/devotion-swap-dialog'
import {DevotionHistoryControls} from '@/components/devotions/history-controls'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, type TableSort, dataTableColumns} from '@/components/ui/data-table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {MultiSelect} from '@/components/ui/multi-select'
import {SearchInput} from '@/components/ui/search-input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {SERVER_PAGE_SIZE_OPTIONS, useTablePaging} from '@/hooks/use-table-paging'
import {formatDate} from '@/lib/date'
import {
  type Devotion,
  generateFacebookDescription,
  generatePodcastDescription,
  generatePodcastTitle,
  generateSongDescription,
  generateSongTitle,
  generateYoutubeDescription,
  toggleDevotionField,
  youtubeSearchUrl,
} from '@/lib/devotion-api'
import {devotionsQueries} from '@/lib/queries/devotions'
import {queryKeys} from '@/lib/query-keys'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Link, useNavigate} from '@tanstack/react-router'
import {AlertTriangle, ArrowRightLeft, Camera, Check, EllipsisVertical, Flag, Plus, X} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

const TYPE_STYLES: Record<string, {className: string; label: string}> = {
  original: {className: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200', label: 'Original'},
  favorite: {className: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200', label: 'Favorite'},
  guest: {className: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200', label: 'Guest'},
  revisit: {className: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200', label: 'Revisit'},
}

function parseNumbers(raw: string | null): number[] {
  try {
    const value: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(value) ? value.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}

function TypeBadge({devotion}: {devotion: Devotion}) {
  const style = TYPE_STYLES[devotion.devotionType] || TYPE_STYLES.original
  let label = style.label
  if (devotion.devotionType === 'guest' && devotion.guestSpeaker) {
    label = `${devotion.guestSpeaker}${devotion.guestNumber ? ` #${devotion.guestNumber}` : ''}`
    const earlier = parseNumbers(devotion.referencedDevotions)
    if (earlier.length > 0) label += ` · re-air of #${earlier[0]}`
  } else if (devotion.devotionType === 'revisit' && devotion.referencedDevotions) {
    try {
      const nums = JSON.parse(devotion.referencedDevotions) as number[]
      label = `Revisit #${nums.join(', #')}`
    } catch {
      label = 'Revisit'
    }
  }
  return (
    <div className="flex items-center gap-1.5">
      <Badge variant="outline" className={style.className}>
        {label}
      </Badge>
      {devotion.devotionType === 'revisit' && devotion.chainAuditStatus === 'issues' && (
        <span title="Chain has potential issues">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
        </span>
      )}
      {devotion.devotionType === 'revisit' && devotion.chainAuditStatus === 'ok' && (
        <span title="Chain is complete">
          <Check className="h-3.5 w-3.5 text-green-600" />
        </span>
      )}
    </div>
  )
}

function CheckboxCell({checked, onClick}: {checked: boolean; onClick: (e: React.MouseEvent) => void}) {
  return (
    <div
      className="flex items-center justify-center cursor-pointer h-7 w-7 rounded-lg border border-border hover:bg-muted/50 mx-auto"
      onClick={onClick}
    >
      {checked ? <Check className="h-4 w-4 text-green-600" /> : <X className="h-4 w-4 text-red-500" />}
    </div>
  )
}

function FlagCell({flagged, onClick}: {flagged: boolean; onClick: (e: React.MouseEvent) => void}) {
  return (
    <div
      className="flex items-center justify-center cursor-pointer h-7 w-7 rounded-lg border border-border hover:bg-muted/50 mx-auto"
      onClick={onClick}
    >
      <Flag className={`h-4 w-4 ${flagged ? 'text-red-500 fill-red-500' : 'text-muted-foreground'}`} />
    </div>
  )
}

function CopyMenu({devotion}: {devotion: Devotion}) {
  const [swapOpen, setSwapOpen] = useState(false)
  const copy = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => toast.success(`${label} copied`))
  }

  const songTitle = generateSongTitle(devotion)
  const songDesc = generateSongDescription(devotion)
  const ytDesc = devotion.youtubeDescription || generateYoutubeDescription(devotion)
  const fbDesc = generateFacebookDescription(devotion)
  const podDesc = generatePodcastDescription(devotion)
  const podTitle = generatePodcastTitle(devotion)
  const hasSong = songTitle || songDesc

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label="More actions" onClick={(e) => e.stopPropagation()}>
            <EllipsisVertical className="h-4 w-4 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem asChild>
            <a href={youtubeSearchUrl(devotion.number)} target="_blank" rel="noopener noreferrer">
              Find on YouTube
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setSwapOpen(true)}>
            <ArrowRightLeft className="h-4 w-4 mr-2" />
            Swap with…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="font-bold">Copy</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => copy(podTitle, 'Title')}>Title</DropdownMenuItem>
          <DropdownMenuItem onClick={() => copy(ytDesc, 'YouTube description')}>YouTube Description</DropdownMenuItem>
          <DropdownMenuItem onClick={() => copy(fbDesc, 'FB/IG description')}>FB/IG Description</DropdownMenuItem>
          <DropdownMenuItem onClick={() => copy(podDesc, 'Podcast description')}>Podcast Description</DropdownMenuItem>
          {hasSong && <DropdownMenuSeparator />}
          {songTitle && <DropdownMenuItem onClick={() => copy(songTitle, 'Song title')}>Song Title</DropdownMenuItem>}
          {songDesc && (
            <DropdownMenuItem onClick={() => copy(songDesc, 'Song description')}>Song Description</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <DevotionSwapDialog devotion={devotion} open={swapOpen} onOpenChange={setSwapOpen} />
    </>
  )
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1).toLocaleDateString('en-US', {month: 'long', year: 'numeric'})
}

type ColumnKey =
  | 'date'
  | 'number'
  | 'type'
  | 'subcode'
  | 'reference'
  | 'song'
  | 'produced'
  | 'rendered'
  | 'youtube'
  | 'facebookInstagram'
  | 'podcast'

const ALWAYS_VISIBLE: ColumnKey[] = ['date', 'number']

const COLUMNS: {key: ColumnKey; label: string; defaultHidden?: boolean}[] = [
  {key: 'type', label: 'Type'},
  {key: 'subcode', label: 'Subcode', defaultHidden: true},
  {key: 'reference', label: 'Reference'},
  {key: 'song', label: 'Song'},
  {key: 'produced', label: 'Produced'},
  {key: 'rendered', label: 'R/V'},
  {key: 'youtube', label: 'YouTube'},
  {key: 'facebookInstagram', label: 'FB/IG'},
  {key: 'podcast', label: 'Podcast'},
]

const DEFAULT_HIDDEN = COLUMNS.filter((c) => c.defaultHidden).map((c) => c.key)

const column = dataTableColumns<Devotion>()

export function DevotionListPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = usePersistedState('devotions.search', '')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [typeFilters, setTypeFilters] = usePersistedState<string[]>('devotions.typeFilters', [])
  const [statusFilter, setStatusFilter] = usePersistedState('devotions.statusFilter', 'all')
  const [pipelineFilters, setPipelineFilters] = usePersistedState<string[]>('devotions.pipelineFilters', [])
  const [flaggedFilter, setFlaggedFilter] = usePersistedState('devotions.flaggedFilter', 'all')
  const [monthFilters, setMonthFilters] = usePersistedState<string[]>('devotions.monthFilters', [])
  const {page, setPage, pageSize, paging} = useTablePaging('devotions', 50, SERVER_PAGE_SIZE_OPTIONS)
  const [hiddenColumns, setHiddenColumns] = usePersistedState<ColumnKey[]>('devotions.hiddenColumns', DEFAULT_HIDDEN)
  const isVisible = (key: ColumnKey) => ALWAYS_VISIBLE.includes(key) || !hiddenColumns.includes(key)
  const columnVisibility = Object.fromEntries(COLUMNS.map((c) => [c.key, isVisible(c.key)]))

  const {data: draftCount = 0} = useQuery({...devotionsQueries.scanDrafts(), select: (drafts) => drafts.length})

  const {data: availableMonths} = useQuery(devotionsQueries.months())
  const monthOptions = (availableMonths || []).map((ym: string) => ({value: ym, label: formatMonthLabel(ym)}))
  const [sort, setSort] = usePersistedState<'date' | 'number'>('devotions.sort', 'date')
  const [sortDir, setSortDir] = usePersistedState<'asc' | 'desc'>('devotions.sortDir', 'desc')

  const {data, isLoading} = useQuery(
    devotionsQueries.list({
      search: debouncedSearch,
      types: typeFilters,
      status: statusFilter,
      pipeline: pipelineFilters,
      flagged: flaggedFilter,
      months: monthFilters,
      page,
      pageSize,
      sort,
      sortDir,
    }),
  )

  const toggleMutation = useMutation({
    mutationFn: ({id, field}: {id: number; field: string}) => toggleDevotionField(id, field),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.devotions})
      // Also drop the per-devotion detail cache, or opening that devotion next
      // shows the pre-toggle value it cached on a previous visit.
      queryClient.invalidateQueries({queryKey: queryKeys.devotion()})
      // Fixed id so ticking several boxes down the table replaces one toast.
      toast.success('Devotion updated', {id: 'devotion-autosave'})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const tableSort: TableSort = {id: sort, desc: sortDir === 'desc'}
  const onSortChange = (next: TableSort) => {
    if (!next) return
    setSort(next.id as 'date' | 'number')
    setSortDir(next.desc ? 'desc' : 'asc')
  }

  const toggle = (devotion: Devotion, field: string) => (e: React.MouseEvent) => {
    e.stopPropagation()
    toggleMutation.mutate({id: devotion.id, field})
  }
  const checkboxColumn = (key: 'produced' | 'rendered' | 'youtube' | 'facebookInstagram' | 'podcast', header: string) =>
    column.display({
      id: key,
      header,
      meta: {headerClassName: 'text-center', cellClassName: 'text-center'},
      cell: ({row}) => <CheckboxCell checked={row.original[key]} onClick={toggle(row.original, key)} />,
    })
  const columns = column.columns([
    column.display({
      id: 'flagged',
      header: () => <Flag className="h-3.5 w-3.5 text-muted-foreground mx-auto" />,
      meta: {headerClassName: 'w-10 text-center', cellClassName: 'text-center'},
      cell: ({row}) => <FlagCell flagged={row.original.flagged} onClick={toggle(row.original, 'flagged')} />,
    }),
    column.accessor('date', {
      header: 'Date',
      sortDescFirst: true,
      meta: {cellClassName: 'text-sm text-muted-foreground whitespace-nowrap'},
      cell: ({getValue}) => formatDate(getValue()),
    }),
    column.accessor('number', {
      header: '#',
      meta: {cellClassName: 'font-medium tabular-nums'},
      cell: ({getValue}) => `#${String(getValue()).padStart(3, '0')}`,
    }),
    column.display({id: 'type', header: 'Type', cell: ({row}) => <TypeBadge devotion={row.original} />}),
    column.display({
      id: 'subcode',
      header: 'Subcode',
      meta: {cellClassName: 'font-mono text-xs text-muted-foreground whitespace-nowrap'},
      cell: ({row}) => row.original.subcode || '—',
    }),
    column.display({
      id: 'reference',
      header: 'Reference',
      meta: {cellClassName: 'max-w-48 truncate'},
      cell: ({row}) => row.original.bibleReference || '—',
    }),
    column.display({
      id: 'song',
      header: 'Song',
      meta: {cellClassName: 'max-w-48 truncate text-muted-foreground'},
      cell: ({row}) => row.original.songName || '—',
    }),
    checkboxColumn('produced', 'Produced'),
    checkboxColumn('rendered', 'R/V'),
    checkboxColumn('youtube', 'YouTube'),
    checkboxColumn('facebookInstagram', 'FB/IG'),
    checkboxColumn('podcast', 'Podcast'),
    column.display({
      id: 'menu',
      header: '',
      meta: {headerClassName: 'w-10', stopRowClick: true},
      cell: ({row}) => <CopyMenu devotion={row.original} />,
    }),
  ])

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Devotions</h2>
        <div className="flex items-center gap-2">
          <DevotionHistoryControls />
          <Button variant="outline" asChild>
            <Link to="/devotions/scan">
              <Camera className="h-4 w-4 mr-2" />
              Scan<span className="hidden sm:inline">&nbsp;Sheet</span>
              {draftCount > 0 && (
                <Badge variant="secondary" className="ml-1.5">
                  {draftCount}
                </Badge>
              )}
            </Link>
          </Button>
          <Button asChild>
            <Link to="/devotions/new">
              <Plus className="h-4 w-4 mr-2" />
              Add<span className="hidden sm:inline">&nbsp;Devotion</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card size="sm">
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
            <SearchInput
              placeholder="Search..."
              value={search}
              onChange={(v) => {
                setSearch(v)
                setPage(1)
              }}
              onClear={() => setPage(1)}
              containerClassName="sm:max-w-sm"
            />
            <MultiSelect
              value={COLUMNS.filter((c) => isVisible(c.key)).map((c) => c.key)}
              onValueChange={(v) => {
                const visible = new Set(v as ColumnKey[])
                setHiddenColumns(COLUMNS.filter((c) => !visible.has(c.key)).map((c) => c.key))
              }}
              options={COLUMNS.map((c) => ({value: c.key, label: c.label}))}
              allLabel="All Columns"
              searchable={false}
              className="w-full sm:w-44"
            />
            <MultiSelect
              value={typeFilters}
              onValueChange={(v) => {
                setTypeFilters(v)
                setPage(1)
              }}
              options={[
                {value: 'original', label: 'Original'},
                {value: 'favorite', label: 'Favorite'},
                {value: 'guest', label: 'Guest'},
                {value: 'revisit', label: 'Revisit'},
              ]}
              allLabel="All Types"
              searchable={false}
              className="w-full sm:w-40"
            />
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="complete">Complete</SelectItem>
                <SelectItem value="incomplete">Incomplete</SelectItem>
              </SelectContent>
            </Select>
            <MultiSelect
              value={pipelineFilters}
              onValueChange={(v) => {
                setPipelineFilters(v)
                setPage(1)
              }}
              options={[
                {value: 'produced', label: 'Produced'},
                {value: 'rendered', label: 'Rendered'},
                {value: 'youtube', label: 'YouTube'},
                {value: 'facebookInstagram', label: 'FB/IG'},
                {value: 'podcast', label: 'Podcast'},
              ]}
              allLabel="All Pipeline"
              placeholder="Missing Step"
              searchable={false}
              className="w-full sm:w-44"
            />
            <Select
              value={flaggedFilter}
              onValueChange={(v) => {
                setFlaggedFilter(v)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Flags</SelectItem>
                <SelectItem value="flagged">Flagged only</SelectItem>
                <SelectItem value="audit">Audit issues only</SelectItem>
              </SelectContent>
            </Select>
            <MultiSelect
              value={monthFilters}
              onValueChange={(v) => {
                setMonthFilters(v)
                setPage(1)
              }}
              options={monthOptions}
              allLabel="All Months"
              className="w-full sm:w-52"
            />
          </div>
        </CardContent>

        {/* Table */}
        {isLoading ? (
          <CardContent>
            <PageSpinner />
          </CardContent>
        ) : (
          <>
            <DataTable
              data={data?.data ?? []}
              columns={columns}
              getRowId={(d) => String(d.id)}
              columnVisibility={columnVisibility}
              sort={tableSort}
              onSortChange={onSortChange}
              manualSorting
              paging={{...paging, total: data?.total ?? 0, noun: 'devotions'}}
              onRowClick={(d) => navigate({to: '/devotions/$id', params: {id: String(d.id)}})}
              emptyMessage="No devotions found."
              containerClassName="overflow-x-auto border-t"
            />
          </>
        )}
      </Card>
    </div>
  )
}
