import {ConfirmDialog} from '@/components/confirm-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {SearchInput} from '@/components/ui/search-input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PageSpinner} from '@/components/ui/spinner'
import type {NurserySchedule} from '@/lib/nursery-api'
import {deleteNurserySchedule, generateNurserySchedule} from '@/lib/nursery-api'
import {nurseryKeys} from '@/lib/nursery-query-keys'
import {nurseryQueries} from '@/lib/queries/nursery'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {getRouteApi, useNavigate} from '@tanstack/react-router'
import {Plus, Trash2} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const PAGE_SIZE = 25

const routeApi = getRouteApi('/_app/nursery/')

function getDefaultMonth(): {month: number; year: number} {
  const now = new Date()
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  return {month: next.getMonth() + 1, year: next.getFullYear()}
}

export function NurserySchedulesPage() {
  const navigate = useNavigate({from: '/nursery/'})
  const queryClient = useQueryClient()
  const [deleteTarget, setDeleteTarget] = useState<NurserySchedule | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [page, setPage] = useState(1)
  const [generateOpenManual, setGenerateOpenManual] = useState(false)
  // The command palette lands here with ?new=1; derived so the dialog opens on the first render.
  const wantsNew = routeApi.useSearch().new === 1
  const generateOpen = generateOpenManual || wantsNew
  const setGenerateOpen = (next: boolean) => {
    setGenerateOpenManual(next)
    // Returned so a caller that navigates next can wait for it: TanStack Router's history merges a
    // replace and a push made in the same tick, which would leave ?new=1 behind as the Back entry.
    if (!next && wantsNew) return navigate({search: (prev) => ({...prev, new: undefined}), replace: true})
  }

  const defaults = getDefaultMonth()
  const [selectedMonth, setSelectedMonth] = useState(String(defaults.month))
  const [selectedYear, setSelectedYear] = useState(String(defaults.year))

  const {data: schedules, isLoading} = useQuery(nurseryQueries.schedules())

  const filtered = useMemo(() => {
    if (!schedules) return []
    if (!debouncedSearch) return schedules
    const q = debouncedSearch.toLowerCase()
    return schedules.filter((s) => {
      const label = `${MONTH_NAMES[s.month - 1]} ${s.year}`.toLowerCase()
      return label.includes(q) || s.status.toLowerCase().includes(q)
    })
  }, [schedules, debouncedSearch])

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteNurserySchedule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: nurseryKeys.schedules})
      setDeleteTarget(null)
      toast.success('Schedule deleted')
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Failed to delete'),
  })

  const generateMutation = useMutation({
    mutationFn: () => generateNurserySchedule(Number(selectedMonth), Number(selectedYear)),
    onSuccess: async (data) => {
      queryClient.invalidateQueries({queryKey: nurseryKeys.schedules})
      await setGenerateOpen(false)
      toast.success('Schedule generated')
      navigate({to: '/nursery/$id', params: {id: String(data.id)}})
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Failed to generate'),
  })

  const currentYear = new Date().getFullYear()
  const currentMonth = new Date().getMonth() + 1

  if (isLoading) return <PageSpinner />

  const column = dataTableColumns<(typeof filtered)[number]>()
  const columns = column.columns([
    column.display({
      id: 'month',
      header: 'Month',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const schedule = row.original
        return (
          <>
            {MONTH_NAMES[schedule.month - 1]} {schedule.year}
          </>
        )
      },
    }),
    column.display({
      id: 'status',
      header: 'Status',

      cell: ({row}) => {
        const schedule = row.original
        return (
          <Badge variant={schedule.status === 'final' ? 'default' : 'secondary'}>
            {schedule.status === 'final' ? 'Final' : 'Draft'}
          </Badge>
        )
      },
    }),
    column.display({
      id: 'created',
      header: 'Created',
      meta: {cellClassName: 'text-muted-foreground'},
      cell: ({row}) => {
        const schedule = row.original
        return new Date(schedule.createdAt).toLocaleDateString()
      },
    }),
    column.display({
      id: 'col3',
      header: '',
      meta: {headerClassName: 'w-16'},
      cell: ({row}) => {
        const schedule = row.original
        return (
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation()
              setDeleteTarget(schedule)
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
        <h2 className="text-2xl font-bold">Nursery</h2>
        <Button onClick={() => setGenerateOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Generate New
        </Button>
      </div>

      <Card size="sm">
        <CardContent>
          <SearchInput
            placeholder="Search schedules..."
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
            getRowId={(schedule) => String(schedule.id)}
            onRowClick={(schedule) => navigate({to: '/nursery/$id', params: {id: String(schedule.id)}})}
            emptyMessage={
              debouncedSearch ? 'No schedules match your search.' : 'No schedules yet. Generate one to get started.'
            }
          />
        </div>
      </Card>

      {/* Generate Schedule Dialog */}
      <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Generate Schedule</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Month</Label>
              <Select
                value={selectedMonth}
                onValueChange={(v) => {
                  setSelectedMonth(v)
                  // If selecting a past month for this year, bump to next year
                  if (Number(selectedYear) === currentYear && Number(v) < currentMonth) {
                    setSelectedYear(String(currentYear + 1))
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_NAMES.map((name, i) => {
                    const monthNum = i + 1
                    const disabled = Number(selectedYear) === currentYear && monthNum < currentMonth
                    return (
                      <SelectItem key={monthNum} value={String(monthNum)} disabled={disabled}>
                        {name}
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Year</Label>
              <Select
                value={selectedYear}
                onValueChange={(v) => {
                  setSelectedYear(v)
                  // If switching to current year and month is in the past, bump month forward
                  if (Number(v) === currentYear && Number(selectedMonth) < currentMonth) {
                    setSelectedMonth(String(currentMonth))
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[currentYear, currentYear + 1].map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGenerateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}>
              {generateMutation.isPending ? 'Generating...' : 'Generate'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Schedule"
        description={`Delete the ${deleteTarget ? `${MONTH_NAMES[deleteTarget.month - 1]} ${deleteTarget.year}` : ''} schedule?`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        loading={deleteMutation.isPending}
      />
    </div>
  )
}
