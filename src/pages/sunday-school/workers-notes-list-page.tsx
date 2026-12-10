import {ConfirmDialog} from '@/components/confirm-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {SearchInput} from '@/components/ui/search-input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import {workersNotesQueries} from '@/lib/queries/workers-notes'
import {
  type WorkersNotesEditionSummary,
  createWorkersNotesEdition,
  deleteWorkersNotesEdition,
  workersNotesKeys,
} from '@/lib/workers-notes-api'
import {type WorkersNotesTerm, termLabel, termRangeLabel} from '@/lib/workers-notes-core'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {Plus, Trash2} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'

const PAGE_SIZE = 25

const TERM_OPTIONS: {value: WorkersNotesTerm; label: string}[] = [
  {value: 1, label: 'January – April'},
  {value: 2, label: 'May – August'},
  {value: 3, label: 'September – December'},
]

const routeApi = getRouteApi('/_app/schedules/sunday-school/')

export function WorkersNotesListPage() {
  const navigate = useNavigate({from: '/schedules/sunday-school/'})
  const queryClient = useQueryClient()
  const [openManual, setOpenManual] = useState(false)
  // The command palette lands here with ?new=1; derived so the dialog opens on the first render.
  const wantsNew = routeApi.useSearch().new === 1
  const open = openManual || wantsNew
  const setOpen = async (next: boolean) => {
    setOpenManual(next)
    if (!next && wantsNew) await navigate({search: (prev) => ({...prev, new: undefined}), replace: true})
  }
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(String(currentYear))
  const [term, setTerm] = useState<string>('1')
  const [startOverride, setStartOverride] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [page, setPage] = useState(1)
  const [deleteTarget, setDeleteTarget] = useState<WorkersNotesEditionSummary | null>(null)

  const {data: editions, isLoading} = useQuery(workersNotesQueries.list())

  const create = useMutation({
    mutationFn: createWorkersNotesEdition,
    onSuccess: (row) => {
      queryClient.invalidateQueries({queryKey: workersNotesKeys.all})
      // Await the replace that drops ?new=1 before pushing the new page, so Back doesn't reopen the dialog.
      void setOpen(false).then(() => navigate({to: '/schedules/sunday-school/$id', params: {id: String(row.id)}}))
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to create edition'),
  })

  const remove = useMutation({
    mutationFn: (id: number) => deleteWorkersNotesEdition(id),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: workersNotesKeys.all})
      setDeleteTarget(null)
      toast.success('Edition deleted')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to delete'),
  })

  if (isLoading) return <PageSpinner />

  const q = debouncedSearch.trim().toLowerCase()
  const filtered = (editions ?? []).filter(
    (e) =>
      !q ||
      e.scopeLabel.toLowerCase().includes(q) ||
      termRangeLabel(e.year, e.term as WorkersNotesTerm)
        .toLowerCase()
        .includes(q),
  )

  const column = dataTableColumns<(typeof filtered)[number]>()
  const columns = column.columns([
    column.display({
      id: 'term',
      header: 'Term',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const e = row.original
        return termRangeLabel(e.year, e.term as WorkersNotesTerm)
      },
    }),
    column.display({
      id: 'months',
      header: 'Months',
      meta: {headerClassName: 'hidden sm:table-cell', cellClassName: 'text-muted-foreground hidden sm:table-cell'},
      cell: ({row}) => {
        const e = row.original
        return e.scopeLabel
      },
    }),
    column.display({
      id: 'lessons',
      header: 'Lessons',
      meta: {cellClassName: 'text-muted-foreground'},
      cell: ({row}) => {
        const e = row.original
        return <>from #{e.startingLessonNumber}</>
      },
    }),
    column.display({
      id: 'status',
      header: 'Status',

      cell: ({row}) => {
        const e = row.original
        return (
          <Badge variant={e.status === 'final' ? 'default' : 'secondary'}>
            {e.status === 'final' ? 'Final' : 'Draft'}
          </Badge>
        )
      },
    }),
    column.display({
      id: 'col4',
      header: '',
      meta: {headerClassName: 'w-16'},
      cell: ({row}) => {
        const e = row.original
        return (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete edition"
            onClick={(ev) => {
              ev.stopPropagation()
              setDeleteTarget(e)
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )
      },
    }),
  ])

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">Sunday School</h2>
        <Button onClick={() => setOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Edition
        </Button>
      </div>

      <p className="text-muted-foreground max-w-2xl text-sm">
        Four-Month Workers&rsquo; Notes — two printed pages per term covering the year&rsquo;s theme, the monthly songs
        and mottos, and the Betty Lukens lesson schedule.
      </p>

      <Card size="sm">
        <CardContent>
          <SearchInput
            placeholder="Search by term or months..."
            value={search}
            onChange={(v) => {
              setSearch(v)
              setPage(1)
            }}
            onClear={() => setPage(1)}
            containerClassName="sm:max-w-sm"
          />
        </CardContent>
        <div className="overflow-x-auto border-t">
          <DataTable
            paging={{page: page, onPageChange: setPage, pageSize: PAGE_SIZE, noun: 'editions'}}
            footerClassName="px-4"
            data={filtered}
            columns={columns}
            getRowId={(e) => String(e.id)}
            onRowClick={(e) => navigate({to: '/schedules/sunday-school/$id', params: {id: String(e.id)}})}
            emptyMessage={
              editions?.length
                ? 'No editions match your search.'
                : 'No editions yet. Click "New Edition" to create one.'
            }
          />
        </div>
      </Card>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Edition"
        description={`Delete the ${deleteTarget ? termRangeLabel(deleteTarget.year, deleteTarget.term as WorkersNotesTerm) : ''} edition? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
        loading={remove.isPending}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Edition</DialogTitle>
            <DialogDescription>
              Seeds the bullets from the previous edition, one lesson row per Sunday, and continues the lesson numbering
              automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Year</Label>
                <Input value={year} onChange={(e) => setYear(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Term</Label>
                <Select value={term} onValueChange={setTerm}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TERM_OPTIONS.map((t) => (
                      <SelectItem key={t.value} value={String(t.value)}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-muted-foreground text-xs">
              Will cover {termLabel(Number(year) || currentYear, Number(term) as WorkersNotesTerm)}.
            </p>
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Starting lesson number</Label>
              <p className="text-muted-foreground text-xs">
                Leave blank to continue from the previous edition, or to start at 1 if there isn't one.
              </p>
              <Input
                value={startOverride}
                onChange={(e) => setStartOverride(e.target.value)}
                placeholder="auto"
                className="w-32"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={create.isPending}
              onClick={() =>
                create.mutate({
                  year: Number(year),
                  term: Number(term),
                  ...(startOverride.trim() ? {startingLessonNumber: Number(startOverride)} : {}),
                })
              }
            >
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
