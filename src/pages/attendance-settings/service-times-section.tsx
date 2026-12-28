import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {ConfirmButton} from '@/components/ui/confirm-button'
import {DataTable, dataTableColumns} from '@/components/ui/data-table'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {PageSpinner} from '@/components/ui/spinner'
import {
  DAY_NAMES,
  type ServiceTime,
  createServiceTime,
  deleteServiceTime,
  reorderServiceTimes,
  updateServiceTime,
} from '@/lib/attendance-api'
import {attendanceQueries} from '@/lib/queries/attendance'
import {queryKeys} from '@/lib/query-keys'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {ArrowDown, ArrowUp, Pencil, Plus, Trash2} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

function formatTime(t: string) {
  const [h, m] = t.split(':').map(Number)
  const ampm = h >= 12 ? 'pm' : 'am'
  const h12 = h % 12 || 12
  return `${h12}:${String(m).padStart(2, '0')}${ampm}`
}

export function ServiceTimesSection() {
  const qc = useQueryClient()
  const {data: times, isLoading} = useQuery(attendanceQueries.serviceTimes(true))

  const [editing, setEditing] = useState<ServiceTime | null>(null)
  const [creating, setCreating] = useState(false)

  // A rename relabels the attendance records table, which carries each record's service time name.
  const invalidate = () => {
    qc.invalidateQueries({queryKey: queryKeys.serviceTimes()})
    qc.invalidateQueries({queryKey: queryKeys.attendanceRecords()})
  }

  const saveMutation = useMutation({
    mutationFn: (data: {id?: number; name: string; dayOfWeek: number; time: string}) =>
      data.id
        ? updateServiceTime(data.id, {name: data.name, dayOfWeek: data.dayOfWeek, time: data.time})
        : createServiceTime({name: data.name, dayOfWeek: data.dayOfWeek, time: data.time}),
    onSuccess: () => {
      invalidate()
      setEditing(null)
      setCreating(false)
      toast.success('Service time saved')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Save failed'),
  })

  const toggleMutation = useMutation({
    mutationFn: ({id, active}: {id: number; active: boolean}) => updateServiceTime(id, {active}),
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Update failed'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteServiceTime(id),
    onSuccess: () => {
      invalidate()
      toast.success('Service time deleted')
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Delete failed'),
  })

  const reorderMutation = useMutation({
    mutationFn: (ids: number[]) => reorderServiceTimes(ids),
    onSuccess: invalidate,
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Reorder failed'),
  })

  function move(index: number, dir: -1 | 1) {
    if (!times) return
    const ids = times.map((t) => t.id)
    const j = index + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    reorderMutation.mutate(ids)
  }

  if (isLoading) return <PageSpinner />
  const list = times ?? []

  const column = dataTableColumns<(typeof list)[number]>()
  const columns = column.columns([
    column.display({
      id: 'order',
      header: 'Order',
      meta: {headerClassName: 'w-20'},
      cell: ({row}) => {
        const i = row.index
        return (
          <div className="flex gap-0.5">
            <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" disabled={i === list.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown className="h-4 w-4" />
            </Button>
          </div>
        )
      },
    }),
    column.display({
      id: 'name',
      header: 'Name',
      meta: {cellClassName: 'font-medium'},
      cell: ({row}) => {
        const st = row.original
        return st.name
      },
    }),
    column.display({
      id: 'day',
      header: 'Day',

      cell: ({row}) => {
        const st = row.original
        return DAY_NAMES[st.dayOfWeek]
      },
    }),
    column.display({
      id: 'time',
      header: 'Time',

      cell: ({row}) => {
        const st = row.original
        return formatTime(st.time)
      },
    }),
    column.display({
      id: 'records',
      header: 'Records',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center text-muted-foreground'},
      cell: ({row}) => {
        const st = row.original
        return st.recordCount
      },
    }),
    column.display({
      id: 'active',
      header: 'Active',
      meta: {headerClassName: 'text-center', cellClassName: 'text-center'},
      cell: ({row}) => {
        const st = row.original
        return (
          <Button variant="ghost" size="sm" onClick={() => toggleMutation.mutate({id: st.id, active: !st.active})}>
            {st.active ? 'Active' : 'Retired'}
          </Button>
        )
      },
    }),
    column.display({
      id: 'col6',
      header: '',
      meta: {headerClassName: 'w-24'},
      cell: ({row}) => {
        const st = row.original
        return (
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" onClick={() => setEditing(st)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <ConfirmButton
              variant="ghost"
              size="icon"
              disabled={st.recordCount > 0}
              title={st.recordCount > 0 ? 'Retire instead — it has records' : 'Delete'}
              armedLabel="Delete?"
              onConfirm={() => deleteMutation.mutate(st.id)}
            >
              <Trash2 className="h-4 w-4" />
            </ConfirmButton>
          </div>
        )
      },
    }),
  ])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          The services attendance is recorded against, in the order they appear on a recorder&rsquo;s sheet.
        </p>
        <Button onClick={() => setCreating(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Service Time
        </Button>
      </div>

      <Card size="sm">
        <div className="overflow-x-auto">
          <DataTable
            data={list}
            columns={columns}
            getRowId={(st) => String(st.id)}
            rowClassName={(tableRow) => {
              const st = tableRow.original
              return st.active ? '' : 'opacity-50'
            }}
            emptyMessage="No service times yet. Add one to get started."
          />
        </div>
      </Card>

      <ServiceTimeDialog
        open={creating || !!editing}
        initial={editing}
        pending={saveMutation.isPending}
        onClose={() => {
          setCreating(false)
          setEditing(null)
        }}
        onSave={(data) => saveMutation.mutate(editing ? {id: editing.id, ...data} : data)}
      />
    </div>
  )
}

const serviceTimeSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name'),
  dayOfWeek: z.string(),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Pick a time'),
})

function ServiceTimeDialog(props: {
  open: boolean
  initial: ServiceTime | null
  pending: boolean
  onClose: () => void
  onSave: (data: {name: string; dayOfWeek: number; time: string}) => void
}) {
  const {open, initial, onClose} = props
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit Service Time' : 'Add Service Time'}</DialogTitle>
        </DialogHeader>
        {/* Mounted with the dialog (keyed by the target), so it starts from the Service Time each time. */}
        {open ? <ServiceTimeForm key={initial?.id ?? 'new'} {...props} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function ServiceTimeForm({initial, pending, onClose, onSave}: React.ComponentProps<typeof ServiceTimeDialog>) {
  const form = useAppForm({
    defaultValues: {
      name: initial?.name ?? '',
      dayOfWeek: String(initial?.dayOfWeek ?? 0),
      time: initial?.time ?? '09:45',
    },
    validators: {onChange: serviceTimeSchema},
    onSubmit: ({value}) => onSave({name: value.name.trim(), dayOfWeek: Number(value.dayOfWeek), time: value.time}),
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="space-y-4">
        <form.AppField name="name">
          {(f) => <f.TextField id="st-name" label="Name" placeholder="Sunday 11:00am" />}
        </form.AppField>
        <form.AppField name="dayOfWeek">
          {(f) => (
            <f.SelectField
              label="Day"
              searchable={false}
              className="w-full"
              options={DAY_NAMES.map((d, i) => ({value: String(i), label: d}))}
            />
          )}
        </form.AppField>
        <form.AppField name="time">{(f) => <f.TimeField id="st-time" label="Time" />}</form.AppField>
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
