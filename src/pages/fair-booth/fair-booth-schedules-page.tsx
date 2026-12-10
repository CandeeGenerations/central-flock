import {ConfirmDialog} from '@/components/confirm-dialog'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {DatePicker} from '@/components/ui/date-time-picker'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import {formatDate} from '@/lib/date'
import {schedulesQueries} from '@/lib/queries/schedules'
import {
  type FairBoothScheduleListRow,
  createFairBoothSchedule,
  deleteFairBoothSchedule,
  schedulesKeys,
} from '@/lib/schedules-api'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {Plus, Trash2} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'

const PAGE_SIZE = 25

function nextFridayIso(): string {
  const d = new Date()
  const dow = d.getDay()
  // Friday = 5; if today is Friday, use today, else next Friday.
  const delta = (5 - dow + 7) % 7
  d.setDate(d.getDate() + delta)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function isFriday(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).getDay() === 5
}

const routeApi = getRouteApi('/_app/schedules/fair-booth/')

export function FairBoothSchedulesPage() {
  const navigate = useNavigate({from: '/schedules/fair-booth/'})
  const queryClient = useQueryClient()
  const [deleteTarget, setDeleteTarget] = useState<FairBoothScheduleListRow | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [page, setPage] = useState(1)
  const [createOpenManual, setCreateOpenManual] = useState(false)
  // The command palette lands here with ?new=1; derived so the dialog opens on the first render.
  const wantsNew = routeApi.useSearch().new === 1
  const createOpen = createOpenManual || wantsNew
  const setCreateOpen = (next: boolean) => {
    setCreateOpenManual(next)
    // Returned so a caller that navigates next can wait for it: TanStack Router's history merges a
    // replace and a push made in the same tick, which would leave ?new=1 behind as the Back entry.
    if (!next && wantsNew) return navigate({search: (prev) => ({...prev, new: undefined}), replace: true})
  }
  const [scopeStart, setScopeStart] = useState(nextFridayIso())
  const [scopeLabel, setScopeLabel] = useState('')

  const {data: schedules, isLoading} = useQuery(schedulesQueries.fairBoothList())

  const filtered = useMemo(() => {
    if (!schedules) return []
    if (!debouncedSearch) return schedules
    const q = debouncedSearch.toLowerCase()
    return schedules.filter((s) => s.scopeLabel.toLowerCase().includes(q))
  }, [schedules, debouncedSearch])

  const createMutation = useMutation({
    mutationFn: () => createFairBoothSchedule({scopeStart, scopeLabel: scopeLabel.trim() || undefined}),
    onSuccess: async (row) => {
      queryClient.invalidateQueries({queryKey: schedulesKeys.fairBoothList})
      await setCreateOpen(false)
      setScopeLabel('')
      navigate({to: '/schedules/fair-booth/$id', params: {id: String(row.id)}})
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to create'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteFairBoothSchedule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: schedulesKeys.fairBoothList})
      setDeleteTarget(null)
      toast.success('Schedule deleted')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed to delete'),
  })

  if (isLoading) return <PageSpinner />

  const column = dataTableColumns<(typeof filtered)[number]>()
  const columns = column.columns([
    column.display({
      id: 'scope',
      header: 'Scope',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const s = row.original
        return s.scopeLabel
      },
    }),
    column.display({
      id: 'signups',
      header: 'Signups',

      cell: ({row}) => {
        const s = row.original
        return s.signupCount
      },
    }),
    column.display({
      id: 'updated',
      header: 'Updated',
      meta: {cellClassName: 'text-muted-foreground'},
      cell: ({row}) => {
        const s = row.original
        return formatDate(s.updatedAt)
      },
    }),
    column.display({
      id: 'col3',
      header: '',
      meta: {headerClassName: 'w-16'},
      cell: ({row}) => {
        const s = row.original
        return (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete schedule"
            onClick={(e) => {
              e.stopPropagation()
              setDeleteTarget(s)
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )
      },
    }),
  ])

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Fair Booth Schedules</h2>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Schedule
        </Button>
      </div>

      <Card size="sm">
        <CardContent>
          <SearchInput
            placeholder="Search by scope label..."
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
            paging={{page: page, onPageChange: setPage, pageSize: PAGE_SIZE, noun: 'schedules'}}
            footerClassName="px-4"
            data={filtered}
            columns={columns}
            getRowId={(s) => String(s.id)}
            onRowClick={(s) => navigate({to: '/schedules/fair-booth/$id', params: {id: String(s.id)}})}
            emptyMessage={
              debouncedSearch
                ? 'No schedules match your search.'
                : 'No fair booth schedules yet. Click "New Schedule" to create one.'
            }
          />
        </div>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Fair Booth Schedule</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Starting Friday</Label>
              <DatePicker value={scopeStart} onChange={(v) => setScopeStart(v || nextFridayIso())} />
              {!isFriday(scopeStart) && (
                <p className="text-destructive text-xs mt-1">Must be a Friday — fair runs Fri to next Sat.</p>
              )}
            </div>
            <div>
              <Label>Scope label (optional)</Label>
              <Input
                value={scopeLabel}
                onChange={(e) => setScopeLabel(e.target.value)}
                placeholder="Auto: e.g. September 8–16, 2025"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!isFriday(scopeStart) || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? 'Creating...' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete schedule?"
        description={`This permanently removes "${deleteTarget?.scopeLabel}" and all its signups.`}
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  )
}
