import {ConfirmDialog} from '@/components/confirm-dialog'
import {NurseryWorkerForm} from '@/components/nursery/nursery-worker-form'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent} from '@/components/ui/card'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {SearchInput} from '@/components/ui/search-input'
import {PageSpinner} from '@/components/ui/spinner'
import type {NurseryWorker} from '@/lib/nursery-api'
import {createNurseryWorker, deleteNurseryWorker, updateNurseryWorker, updateWorkerServices} from '@/lib/nursery-api'
import {nurseryKeys} from '@/lib/nursery-query-keys'
import {nurseryQueries} from '@/lib/queries/nursery'
import {cn} from '@/lib/utils'
import {useDebouncedValue} from '@tanstack/react-pacer'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Pencil, Plus, Trash2} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'

// Short badge labels are derived from the Service Time's own name rather than
// a hardcoded map, so renaming a service renames the badge. See docs/adr/0025.
function shortServiceLabel(label: string): string {
  const trimmed = label.trim()
  if (/sunday school/i.test(trimmed)) return 'SS'
  if (/^sunday morning/i.test(trimmed)) return 'AM'
  if (/^sunday evening/i.test(trimmed)) return 'PM'
  if (/^wednesday/i.test(trimmed)) return 'Wed'
  return trimmed
    .split(/\s+/)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

const PAGE_SIZE = 25

export function NurseryWorkersPane() {
  const queryClient = useQueryClient()
  const [formOpen, setFormOpen] = useState(false)
  const [editingWorker, setEditingWorker] = useState<NurseryWorker | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<NurseryWorker | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch] = useDebouncedValue(search, {wait: 250})
  const [page, setPage] = useState(1)

  const {data: workers, isLoading} = useQuery(nurseryQueries.workers())
  const {data: serviceConfig} = useQuery(nurseryQueries.serviceConfig())
  const serviceLabels = useMemo(() => {
    const map = new Map<number, string>()
    serviceConfig?.forEach((c) => map.set(c.serviceTimeId, shortServiceLabel(c.label)))
    return map
  }, [serviceConfig])

  const filtered = useMemo(() => {
    if (!workers) return []
    if (!debouncedSearch) return workers
    const q = debouncedSearch.toLowerCase()
    return workers.filter((w) => w.displayName.toLowerCase().includes(q))
  }, [workers, debouncedSearch])

  const createMutation = useMutation({
    mutationFn: createNurseryWorker,
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: nurseryKeys.workers})
      setFormOpen(false)
      toast.success('Worker added')
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Failed to create worker'),
  })

  const updateMutation = useMutation({
    mutationFn: async (data: {
      id: number
      personId: number
      name: string | null
      maxPerMonth: number
      allowMultiplePerDay: boolean
      services: {serviceTimeId: number; maxPerMonth: number | null}[]
    }) => {
      await updateNurseryWorker(data.id, {
        personId: data.personId,
        name: data.name,
        maxPerMonth: data.maxPerMonth,
        allowMultiplePerDay: data.allowMultiplePerDay,
      })
      await updateWorkerServices(data.id, data.services)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: nurseryKeys.workers})
      // Schedules show worker names.
      queryClient.invalidateQueries({queryKey: nurseryKeys.schedule()})
      setEditingWorker(null)
      toast.success('Worker updated')
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Failed to update worker'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteNurseryWorker(id),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: nurseryKeys.workers})
      // Schedules show worker names.
      queryClient.invalidateQueries({queryKey: nurseryKeys.schedule()})
      setDeleteTarget(null)
      toast.success('Worker deleted')
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Failed to delete worker'),
  })

  const toggleActiveMutation = useMutation({
    mutationFn: ({id, isActive}: {id: number; isActive: boolean}) => updateNurseryWorker(id, {isActive}),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: nurseryKeys.workers})
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : 'Failed to update worker'),
  })

  if (isLoading) return <PageSpinner />

  const column = dataTableColumns<(typeof filtered)[number]>()
  const columns = column.columns([
    column.display({
      id: 'name',
      header: 'Name',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const worker = row.original
        return worker.displayName
      },
    }),
    column.display({
      id: 'services',
      header: 'Services',

      cell: ({row}) => {
        const worker = row.original
        return (
          <div className="flex gap-1 flex-wrap">
            {worker.services.map((svc) => (
              <Badge key={svc.serviceTimeId} variant="secondary" className="text-xs">
                {serviceLabels.get(svc.serviceTimeId) ?? `#${svc.serviceTimeId}`}
                {svc.maxPerMonth ? ` (${svc.maxPerMonth})` : ''}
              </Badge>
            ))}
          </div>
        )
      },
    }),
    column.display({
      id: 'maxMonth',
      header: 'Max/Month',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center'},
      cell: ({row}) => {
        const worker = row.original
        return worker.maxPerMonth
      },
    }),
    column.display({
      id: 'multiDay',
      header: 'Multi-Day',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center'},
      cell: ({row}) => {
        const worker = row.original
        return worker.allowMultiplePerDay ? 'Yes' : 'No'
      },
    }),
    column.display({
      id: 'active',
      header: 'Active',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center'},
      cell: ({row}) => {
        const worker = row.original
        return (
          <button
            type="button"
            aria-pressed={worker.isActive}
            title={worker.isActive ? 'Click to mark inactive' : 'Click to mark active'}
            className={cn(
              'rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
              worker.isActive
                ? 'bg-green-100 text-green-800 hover:bg-green-200 dark:bg-green-900/60 dark:text-green-200 dark:hover:bg-green-900'
                : 'bg-muted text-muted-foreground hover:bg-muted/70',
            )}
            onClick={() => toggleActiveMutation.mutate({id: worker.id, isActive: !worker.isActive})}
          >
            {worker.isActive ? 'Active' : 'Inactive'}
          </button>
        )
      },
    }),
    column.display({
      id: 'col5',
      header: '',
      meta: {headerClassName: 'w-20'},
      cell: ({row}) => {
        const worker = row.original
        return (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setEditingWorker(worker)
              }}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(worker)}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        )
      },
    }),
  ])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          Who can be scheduled, which services they cover, and how often they come up.
        </p>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Worker
        </Button>
      </div>

      <Card size="sm">
        <CardContent>
          <SearchInput
            placeholder="Search workers..."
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
            paging={{page: page, onPageChange: setPage, pageSize: PAGE_SIZE, noun: 'workers'}}
            footerClassName="px-4"
            data={filtered}
            columns={columns}
            getRowId={(worker) => String(worker.id)}
            rowClassName={(tableRow) => {
              const worker = tableRow.original
              return cn('hover:bg-muted/50', !worker.isActive && 'text-muted-foreground')
            }}
            emptyMessage={debouncedSearch ? 'No workers match your search.' : 'No workers yet. Add one to get started.'}
          />
        </div>
      </Card>

      <NurseryWorkerForm
        open={formOpen}
        onOpenChange={setFormOpen}
        onSave={(data) => createMutation.mutate(data)}
        serviceConfig={serviceConfig ?? []}
        isPending={createMutation.isPending}
      />

      <NurseryWorkerForm
        key={editingWorker?.id}
        open={!!editingWorker}
        onOpenChange={(v) => !v && setEditingWorker(null)}
        worker={editingWorker}
        onSave={(data) => editingWorker && updateMutation.mutate({id: editingWorker.id, ...data})}
        serviceConfig={serviceConfig ?? []}
        isPending={updateMutation.isPending}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Worker"
        description={`Are you sure you want to delete ${deleteTarget?.displayName}? This will remove them from any future schedules.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        loading={deleteMutation.isPending}
      />
    </div>
  )
}
