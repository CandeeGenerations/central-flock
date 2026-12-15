import {useConfirm} from '@/components/confirm-dialog'
import {PageHeader} from '@/components/page-header'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {DataTable, type TableSort, dataTableColumns} from '@/components/ui/data-table'
import {DatePicker} from '@/components/ui/date-time-picker'
import {Input} from '@/components/ui/input'
import {type PageSize} from '@/components/ui/pagination'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner, Spinner} from '@/components/ui/spinner'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'
import {readPersistedState, usePersistedState} from '@/hooks/use-persisted-state'
import {
  type BackfillCandidate,
  type BackfillRowInput,
  type BackfillVideo,
  createBackfillDevotions,
  lookupBackfillVideo,
  suggestBackfillReference,
} from '@/lib/devotion-api'
import {devotionsQueries} from '@/lib/queries/devotions'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useNavigate} from '@tanstack/react-router'
import {AlertTriangle, ExternalLink, Plus, Search, Sparkles} from 'lucide-react'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'

type DevotionType = BackfillRowInput['devotionType']
type Status = 'idle' | 'loading' | 'done' | 'error'

/** What the page has learned or Tyler has changed for one missing number. */
interface RowState {
  video?: BackfillVideo
  lookup: Status
  lookupError?: string
  suggest: Status
  suggestError?: string
  suggestion?: {reference: string | null; songName: string | null}
  include?: boolean
  date?: string
  devotionType?: DevotionType
  bibleReference?: string
  songName?: string
  revisitOf?: string
}

/** A row as shown: the candidate, its state, and the values it would be saved with. */
interface Row {
  candidate: BackfillCandidate
  state: RowState
  include: boolean
  date: string
  devotionType: DevotionType
  bibleReference: string
  songName: string
  revisitOf: string
  ready: boolean
}

const EMPTY: RowState = {lookup: 'idle', suggest: 'idle'}
const PAGE_SIZES: PageSize[] = [25, 50, 100, 'all']
// The rows' work (videos found, suggestions, edits) is kept in this browser so a refresh doesn't lose it.
const ROWS_KEY = 'devotion-backfill-rows'

/** Saved rows, with any lookup that was still running when the page closed set back to idle. */
function restoreStates(): Record<number, RowState> {
  const saved = readPersistedState<Record<number, RowState>>(ROWS_KEY, {})
  const restored: Record<number, RowState> = {}
  for (const [number, state] of Object.entries(saved)) {
    restored[Number(number)] = {
      ...state,
      lookup: state.lookup === 'loading' ? 'idle' : state.lookup,
      suggest: state.suggest === 'loading' ? 'idle' : state.suggest,
    }
  }
  return restored
}

function toRow(candidate: BackfillCandidate, state: RowState = EMPTY): Row {
  const date = state.date ?? state.video?.date ?? ''
  const devotionType = state.devotionType ?? (state.video?.isRevisit ? 'revisit' : 'original')
  const bibleReference = state.bibleReference ?? candidate.chainReference ?? state.suggestion?.reference ?? ''
  const songName = state.songName ?? state.suggestion?.songName ?? ''
  const ready = !!date && !!bibleReference.trim()
  return {
    candidate,
    state,
    include: state.include ?? ready,
    date,
    devotionType,
    bibleReference,
    songName,
    revisitOf: state.revisitOf ?? '',
    ready,
  }
}

/** Runs `work` over `items`, `limit` at a time. */
async function inBatches<T>(items: T[], limit: number, work: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += limit) {
    await Promise.all(items.slice(i, i + limit).map(work))
  }
}

const column = dataTableColumns<Row>()

export function DevotionBackfillPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const {confirm, dialog: confirmDialog} = useConfirm()
  const {data: candidates, isLoading} = useQuery({...devotionsQueries.backfill(), refetchOnMount: 'always'})
  const [states, setStates] = useState<Record<number, RowState>>(restoreStates)
  useEffect(() => {
    try {
      localStorage.setItem(ROWS_KEY, JSON.stringify(states))
    } catch {
      // Storage full or blocked: the page still works, it just won't survive a refresh.
    }
  }, [states])
  const [running, setRunning] = useState<'find' | 'suggest' | null>(null)
  const [page, setPage] = usePersistedState('devotion-backfill-page', 1)
  const [size, setSize] = usePersistedState<PageSize>('devotion-backfill-size', 50)
  // Newest gaps first: the ones most likely to still have their notes around.
  const [sort, setSort] = useState<TableSort>({id: 'number', desc: true})

  const patch = (number: number, change: Partial<RowState>) =>
    setStates((prev) => ({...prev, [number]: {...EMPTY, ...prev[number], ...change}}))

  const rows = (candidates ?? []).map((c) => toRow(c, states[c.number]))

  async function findVideo(number: number) {
    patch(number, {lookup: 'loading', lookupError: undefined})
    try {
      patch(number, {lookup: 'done', video: await lookupBackfillVideo(number)})
    } catch (err) {
      patch(number, {lookup: 'error', lookupError: err instanceof Error ? err.message : 'Not found'})
    }
  }

  async function suggest(number: number, videoId: string) {
    patch(number, {suggest: 'loading', suggestError: undefined, suggestion: undefined})
    try {
      const suggestion = await suggestBackfillReference(videoId)
      if (suggestion.reference) patch(number, {suggest: 'done', suggestion})
      else
        patch(number, {
          suggest: 'error',
          suggestion,
          suggestError: 'Read the transcript but found no Bible reference in it.',
        })
    } catch (err) {
      patch(number, {suggest: 'error', suggestError: err instanceof Error ? err.message : 'Failed'})
    }
  }

  async function findAll() {
    setRunning('find')
    await inBatches(
      rows.filter((r) => r.state.lookup !== 'done').map((r) => r.candidate.number),
      4,
      findVideo,
    )
    setRunning(null)
  }

  async function suggestAll() {
    setRunning('suggest')
    const todo = rows.filter((r) => r.state.video && !r.bibleReference && r.state.suggest !== 'done')
    await inBatches(todo, 3, (r) => suggest(r.candidate.number, r.state.video!.videoId))
    setRunning(null)
  }

  const toSave = rows.filter((r) => r.include && r.ready)

  const createMutation = useMutation({
    mutationFn: () =>
      createBackfillDevotions(
        toSave.map((r) => ({
          number: r.candidate.number,
          date: r.date,
          devotionType: r.devotionType,
          bibleReference: r.bibleReference,
          songName: r.songName || null,
          revisitOf: r.revisitOf ? Number(r.revisitOf) : null,
          youtubeDescription: r.state.video?.description ?? null,
        })),
      ),
    onSuccess: ({created, failed}) => {
      if (created.length > 0) toast.success(`Added ${created.length} devotion${created.length === 1 ? '' : 's'}`)
      for (const f of failed) toast.error(`#${f.number}: ${f.error}`)
      setStates((prev) => {
        const next = {...prev}
        for (const n of created) delete next[n]
        return next
      })
      void queryClient.invalidateQueries({queryKey: queryKeys.devotionBackfill})
      void queryClient.invalidateQueries({queryKey: queryKeys.devotionAudit})
      void queryClient.invalidateQueries({queryKey: queryKeys.devotions})
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add devotions'),
  })

  const columns = column.columns([
    column.display({
      id: 'include',
      header: '',
      meta: {headerClassName: 'w-8', stopRowClick: true},
      cell: ({row}) => (
        <Checkbox
          checked={row.original.include}
          disabled={!row.original.ready}
          aria-label={`Include #${row.original.candidate.number}`}
          onCheckedChange={(v) => patch(row.original.candidate.number, {include: v === true})}
        />
      ),
    }),
    column.accessor((r) => r.candidate.number, {
      id: 'number',
      header: '#',
      sortFn: 'basic',
      meta: {cellClassName: 'font-medium tabular-nums'},
      cell: ({row}) => `#${row.original.candidate.number}`,
    }),
    column.display({
      id: 'video',
      header: 'Video',
      cell: ({row}) => {
        const {state, candidate} = row.original
        if (state.lookup === 'loading') return <Spinner size="sm" />
        if (state.lookup === 'error')
          return (
            <span className="text-xs text-destructive" title={state.lookupError}>
              Not found
            </span>
          )
        if (!state.video)
          return (
            <Button variant="ghost" size="xs" onClick={() => findVideo(candidate.number)}>
              <Search className="h-3 w-3" />
              Find
            </Button>
          )
        return (
          <div className="flex items-center gap-1.5">
            <a
              href={`https://www.youtube.com/watch?v=${state.video.videoId}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline text-sm"
            >
              Watch <ExternalLink className="h-3 w-3" />
            </a>
            {state.video.isRevisit && <Badge variant="outline">revisited</Badge>}
            {state.video.hasCaptions === false && <Badge variant="outline">no captions</Badge>}
          </div>
        )
      },
    }),
    column.display({
      id: 'date',
      header: 'Date',
      cell: ({row}) => {
        const {state, candidate, date} = row.original
        return (
          <div className="flex items-center gap-1">
            <div className="w-44">
              <DatePicker value={date} onChange={(v) => patch(candidate.number, {date: v})} placeholder="Pick a date" />
            </div>
            {state.video?.dateMismatch && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                </TooltipTrigger>
                <TooltipContent>
                  The description says {state.video.date}, but it was published {state.video.publishDate}.
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        )
      },
    }),
    column.display({
      id: 'type',
      header: 'Type',
      cell: ({row}) => (
        <Select
          value={row.original.devotionType}
          onValueChange={(v) => patch(row.original.candidate.number, {devotionType: v as DevotionType})}
        >
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="original">Original</SelectItem>
            <SelectItem value="favorite">Favorite</SelectItem>
            <SelectItem value="revisit">Revisit</SelectItem>
          </SelectContent>
        </Select>
      ),
    }),
    column.display({
      id: 'reference',
      header: 'Bible Reference',
      cell: ({row}) => {
        const {state, candidate, bibleReference} = row.original
        const fromChain = candidate.chainReference && state.bibleReference === undefined
        return (
          <div className="flex items-center gap-1.5">
            <Input
              className="w-48"
              value={bibleReference}
              placeholder={state.suggest === 'loading' ? 'Reading transcript…' : 'e.g. John 3:16'}
              onChange={(e) => patch(candidate.number, {bibleReference: e.target.value})}
            />
            {fromChain ? (
              <Badge variant="outline" title={`Revisited as #${candidate.revisitedBy.join(', #')}`}>
                from #{candidate.revisitedBy[0]}
              </Badge>
            ) : state.suggest === 'loading' ? (
              <Spinner size="sm" />
            ) : state.suggest === 'error' && !bibleReference ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="text-destructive"
                    onClick={() => suggest(candidate.number, state.video!.videoId)}
                  >
                    <AlertTriangle className="h-3 w-3" />
                    {state.suggestion ? 'No verse found' : 'No transcript'}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{state.suggestError} Click to try again, or type the reference.</TooltipContent>
              </Tooltip>
            ) : state.video && !bibleReference ? (
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Suggest from transcript"
                title="Suggest from transcript"
                onClick={() => suggest(candidate.number, state.video!.videoId)}
              >
                <Sparkles className="h-3 w-3" />
              </Button>
            ) : null}
          </div>
        )
      },
    }),
    column.display({
      id: 'extra',
      header: 'Song / Revisit of',
      cell: ({row}) => {
        const {candidate, devotionType, songName, revisitOf} = row.original
        return devotionType === 'revisit' ? (
          <Input
            className="w-28"
            inputMode="numeric"
            placeholder="Earlier #"
            value={revisitOf}
            onChange={(e) => patch(candidate.number, {revisitOf: e.target.value.replace(/\D/g, '')})}
          />
        ) : (
          <Input
            className="w-48"
            placeholder="Song (optional)"
            value={songName}
            onChange={(e) => patch(candidate.number, {songName: e.target.value})}
          />
        )
      },
    }),
  ])

  if (isLoading) return <PageSpinner />

  const found = rows.filter((r) => r.state.video).length
  const withReference = rows.filter((r) => r.bibleReference).length

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      <PageHeader
        title="Backfill Missing Devotions"
        onBack={() => navigate({to: '/devotions/audit'})}
        backLabel="Back to audit"
        subtitle="Find each missing number's YouTube upload, check its date and reference, then add them as finished devotions."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={findAll} disabled={running !== null || rows.length === 0}>
              {running === 'find' ? <Spinner size="sm" /> : <Search className="h-4 w-4" />}
              Find videos
            </Button>
            <Button variant="outline" onClick={suggestAll} disabled={running !== null || found === 0}>
              {running === 'suggest' ? <Spinner size="sm" /> : <Sparkles className="h-4 w-4" />}
              Suggest references
            </Button>
            <Button
              disabled={toSave.length === 0 || createMutation.isPending}
              onClick={() =>
                confirm({
                  title: `Add ${toSave.length} devotion${toSave.length === 1 ? '' : 's'}?`,
                  description: 'They are added with every step done, since they are already published.',
                  confirmLabel: 'Add',
                  onConfirm: () => createMutation.mutate(),
                })
              }
            >
              {createMutation.isPending ? <Spinner size="sm" /> : <Plus className="h-4 w-4" />}
              Add {toSave.length}
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="text-sm text-muted-foreground flex flex-wrap gap-x-6 gap-y-1">
          <span>{rows.length} missing</span>
          <span>{found} videos found</span>
          <span>{withReference} with a reference</span>
          <span>{toSave.length} ready to add</span>
        </CardContent>
      </Card>

      <Card size="sm" className="pt-0">
        <DataTable
          data={rows}
          columns={columns}
          getRowId={(r) => String(r.candidate.number)}
          sort={sort}
          onSortChange={setSort}
          containerClassName="overflow-x-auto"
          emptyMessage="No missing devotion numbers."
          paging={{
            page,
            onPageChange: setPage,
            pageSize: size,
            noun: 'missing numbers',
            sizeOptions: PAGE_SIZES,
            onPageSizeChange: (s) => {
              setSize(s)
              setPage(1)
            },
          }}
        />
      </Card>
      {confirmDialog}
    </div>
  )
}
