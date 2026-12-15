import {AIProgress} from '@/components/ai-progress'
import {ConfirmDialog} from '@/components/confirm-dialog'
import {PassageSourceBadge, PassageWarningBadge} from '@/components/devotions/passage-badges'
import {useAppForm} from '@/components/form/app-form'
import {PageHeader} from '@/components/page-header'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, type TableSort, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner, Spinner} from '@/components/ui/spinner'
import {usePersistedState} from '@/hooks/use-persisted-state'
import {useProgressOperation} from '@/hooks/use-sse'
import {useTablePaging} from '@/hooks/use-table-paging'
import {formatDate} from '@/lib/date'
import {
  type PoolPassage,
  clearUnusedPoolPassages,
  generatePoolPassages,
  setPoolPassageRecorded,
} from '@/lib/devotion-api'
import {devotionsQueries} from '@/lib/queries/devotions'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useNavigate} from '@tanstack/react-router'
import {Check, Sparkles, Trash2, X} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

type FilterMode = 'all' | 'available' | 'used'
type RecordedFilter = 'all' | 'not-recorded' | 'recorded'

const generateSchema = z.object({
  count: z
    .string()
    .regex(/^\d+$/, 'Enter a number from 1 to 20')
    .refine((v) => Number(v) >= 1 && Number(v) <= 20, 'Enter a number from 1 to 20'),
  topic: z.string(),
})

export function DevotionPassagesPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [filter, setFilter] = usePersistedState<FilterMode>('passages.filter.used', 'available')
  const [recordedFilter, setRecordedFilter] = usePersistedState<RecordedFilter>(
    'passages.filter.recorded',
    'not-recorded',
  )
  // Optional sort by planned date or assigned devotion number (sortUndefined keeps blanks at the bottom).
  const [tableSort, setTableSort] = usePersistedState<TableSort>('passages.sort', null)
  const {setPage, paging} = useTablePaging('devotion-passages', 25)
  const [generateOpen, setGenerateOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)

  const {data: allPassages = [], isLoading} = useQuery(devotionsQueries.passagesPool(filter))

  const passages = allPassages.filter((p) => {
    if (recordedFilter === 'recorded') return p.recorded
    if (recordedFilter === 'not-recorded') return !p.recorded
    return true
  })

  const {state: genState, start: startGenerate} = useProgressOperation(
    [
      {message: 'Checking previous passages\u2026', progress: 10},
      {message: 'Generating with Claude\u2026', progress: 25},
      {message: 'Still generating\u2026', progress: 45},
      {message: 'Almost there\u2026', progress: 70},
      {message: 'Processing responses\u2026', progress: 85},
    ],
    3000,
  )

  const handleGenerate = async (count: number, topic: string) => {
    try {
      const data = await startGenerate(() => generatePoolPassages(count, topic))
      queryClient.invalidateQueries({queryKey: queryKeys.passagesPool()})
      if (data.similar > 0) {
        toast.warning(`Generated ${data.generated} passages; ${data.similar} repeat earlier points and are marked`)
      } else {
        toast.success(`Generated ${data.generated} passages`)
      }
      setGenerateOpen(false)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Generation failed')
    }
  }

  // Kept at page level so the count and topic are still there the next time the dialog opens.
  // Enter in either field submits, so a topic can be typed and fired without reaching for the button.
  const generateForm = useAppForm({
    defaultValues: {count: '10', topic: ''},
    validators: {onChange: generateSchema},
    onSubmit: ({value}) => handleGenerate(Number(value.count), value.topic),
  })

  const onSortChange = (next: TableSort) => {
    setTableSort(next)
    setPage(1)
  }

  const availableCount = allPassages.filter((p) => !p.used).length

  // Flushes the un-recorded end of the pool so generation starts from a clean
  // slate. Recorded and used passages are never touched.
  const clearUnusedMutation = useMutation({
    mutationFn: clearUnusedPoolPassages,
    onSuccess: ({deleted}) => {
      queryClient.invalidateQueries({queryKey: queryKeys.passagesPool()})
      setClearOpen(false)
      setPage(1)
      toast.success(deleted === 1 ? 'Cleared 1 passage' : `Cleared ${deleted} passages`)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to clear passages'),
  })

  const handleFilterChange = (mode: FilterMode) => {
    setFilter(mode)
    setPage(1)
  }

  const handleRecordedFilterChange = (mode: RecordedFilter) => {
    setRecordedFilter(mode)
    setPage(1)
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            Passages
            <Badge variant="secondary">{availableCount} available</Badge>
          </span>
        }
        primary={{label: 'Generate', icon: Sparkles, onClick: () => setGenerateOpen(true)}}
        secondary={[{label: 'Clear Unused', icon: Trash2, onClick: () => setClearOpen(true)}]}
      />

      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="Clear Unused Passages"
        description="Deletes every available passage that has not been recorded yet. Recorded passages and any already used on a devotion are kept."
        confirmLabel="Clear"
        variant="destructive"
        onConfirm={() => clearUnusedMutation.mutate()}
        loading={clearUnusedMutation.isPending}
      />

      <Dialog open={generateOpen} onOpenChange={(open) => !genState.isRunning && setGenerateOpen(open)}>
        <DialogContent showCloseButton={!genState.isRunning}>
          <DialogHeader>
            <DialogTitle>Generate Passages</DialogTitle>
          </DialogHeader>
          <form
            id="generate-passages-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!genState.isRunning) void generateForm.handleSubmit()
            }}
          >
            <generateForm.AppField name="count">
              {(field) => (
                <field.TextField
                  label="Number to generate"
                  inputMode="numeric"
                  className="w-28"
                  disabled={genState.isRunning}
                />
              )}
            </generateForm.AppField>
            <generateForm.AppField name="topic">
              {(field) => (
                <field.TextField
                  label="Topic (optional)"
                  placeholder="e.g. freedom, independence (July 4th)"
                  disabled={genState.isRunning}
                />
              )}
            </generateForm.AppField>
            {genState.isRunning && <AIProgress message={genState.message} progress={genState.progress} />}
          </form>
          <DialogFooter showCloseButton={!genState.isRunning}>
            <Button type="submit" form="generate-passages-form" disabled={genState.isRunning}>
              {genState.isRunning ? (
                <>
                  <Spinner size="sm" tone="current" className="mr-1.5" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 mr-1.5" />
                  Generate
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card size="sm">
        <CardContent>
          <div className="flex gap-2">
            <Select value={filter} onValueChange={(v) => handleFilterChange(v as FilterMode)}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="available">Available</SelectItem>
                <SelectItem value="used">Used</SelectItem>
              </SelectContent>
            </Select>
            <Select value={recordedFilter} onValueChange={(v) => handleRecordedFilterChange(v as RecordedFilter)}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="not-recorded">Not Recorded</SelectItem>
                <SelectItem value="recorded">Recorded</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>

        <div className="border-t">
          {isLoading ? (
            <PageSpinner />
          ) : passages.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No passages in pool. Generate some above.</p>
          ) : (
            <DataTable
              data={passages}
              columns={passageColumns}
              getRowId={(p) => String(p.id)}
              sort={tableSort}
              onSortChange={onSortChange}
              allowUnsorted
              paging={{...paging, noun: 'passages'}}
              onRowClick={(p) => navigate({to: '/devotions/passages/$id', params: {id: String(p.id)}})}
            />
          )}
        </div>
      </Card>
    </div>
  )
}

function RecordedToggle({passage}: {passage: PoolPassage}) {
  const queryClient = useQueryClient()
  const toggleRecorded = useMutation({
    mutationFn: () => setPoolPassageRecorded(passage.id, !passage.recorded),
    onSuccess: () => queryClient.invalidateQueries({queryKey: queryKeys.passagesPool()}),
    onError: (err: Error) => toast.error(err.message),
  })
  return (
    <div
      className="flex items-center justify-center cursor-pointer h-7 w-7 rounded-lg border border-border hover:bg-muted/50 mx-auto"
      onClick={() => toggleRecorded.mutate()}
    >
      {passage.recorded ? <Check className="h-4 w-4 text-green-600" /> : <X className="h-4 w-4 text-red-500" />}
    </div>
  )
}

function AssignedDevotion({devotion}: {devotion: NonNullable<PoolPassage['assignedDevotion']>}) {
  const navigate = useNavigate()
  return (
    <Button
      variant="link"
      size="inline"
      type="button"
      className="max-w-full justify-start text-left"
      onClick={() => navigate({to: '/devotions/$id', params: {id: String(devotion.id)}})}
    >
      <span className="truncate">
        #{devotion.number}
        {devotion.title ? ` · ${devotion.title}` : ''}
      </span>
    </Button>
  )
}

const column = dataTableColumns<PoolPassage>()

const passageColumns = column.columns([
  column.display({
    id: 'title',
    header: 'Title',
    meta: {cellClassName: 'font-medium whitespace-normal min-w-64 max-w-md'},
    cell: ({row}) => (
      <>
        <div className="flex flex-wrap items-center gap-1.5">
          {row.original.title}
          <PassageSourceBadge source={row.original.source} />
          <PassageWarningBadge warnings={row.original.warnings} />
        </div>
        {row.original.notes && (
          <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground font-normal" title={row.original.notes}>
            {row.original.notes}
          </div>
        )}
      </>
    ),
  }),
  column.display({id: 'reference', header: 'Reference', cell: ({row}) => row.original.bibleReference}),
  column.accessor((p) => p.plannedDate ?? undefined, {
    id: 'plannedDate',
    header: 'Planned For',
    sortFn: 'basic',
    sortUndefined: 'last',
    meta: {cellClassName: 'whitespace-nowrap'},
    cell: ({row}) =>
      row.original.plannedDate ? (
        formatDate(row.original.plannedDate)
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  }),
  column.display({
    id: 'subcode',
    header: 'Subcode',
    meta: {cellClassName: 'font-mono text-xs text-muted-foreground'},
    cell: ({row}) => row.original.subcode || '—',
  }),
  column.display({
    id: 'recorded',
    header: 'Recorded',
    meta: {headerClassName: 'text-center', cellClassName: 'text-center', stopRowClick: true},
    cell: ({row}) => <RecordedToggle passage={row.original} />,
  }),
  column.display({
    id: 'usedIn',
    header: 'Used In',
    meta: {headerClassName: 'text-center', cellClassName: 'text-center'},
    cell: ({row}) => {
      const usage = row.original.scriptureUsageCount
      return usage > 0 ? (
        <Badge variant={usage > 2 ? 'destructive' : 'secondary'}>{usage}</Badge>
      ) : (
        <span className="text-muted-foreground">0</span>
      )
    },
  }),
  column.display({
    id: 'status',
    header: 'Status',
    cell: ({row}) =>
      row.original.used ? <Badge variant="secondary">Used</Badge> : <Badge variant="default">Available</Badge>,
  }),
  column.accessor((p) => p.assignedDevotion?.number ?? undefined, {
    id: 'assignedDevotion',
    header: 'Assigned Devo',
    sortFn: 'basic',
    sortUndefined: 'last',
    meta: {cellClassName: 'max-w-40'},
    cell: ({row}) =>
      row.original.assignedDevotion ? (
        <span onClick={(e) => e.stopPropagation()}>
          <AssignedDevotion devotion={row.original.assignedDevotion} />
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  }),
])
