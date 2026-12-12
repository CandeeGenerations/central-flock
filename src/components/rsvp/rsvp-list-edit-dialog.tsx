import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {formatDate, formatDateTime} from '@/lib/date'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {queryKeys} from '@/lib/query-keys'
import {type RsvpListDetail, updateRsvpList} from '@/lib/rsvp-api'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'

import {RsvpListFields, type RsvpListFormValues, rsvpListFromForm, rsvpListSchema} from './rsvp-list-form'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  list: RsvpListDetail
}

export function RsvpListEditDialog({open, onOpenChange, list}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl sm:max-h-[calc(100vh-1rem)]">
        <DialogHeader>
          <DialogTitle>Edit RSVP List</DialogTitle>
        </DialogHeader>
        {open && <EditForm list={list} onOpenChange={onOpenChange} />}
      </DialogContent>
    </Dialog>
  )
}

function EditForm({list, onOpenChange}: {list: RsvpListDetail; onOpenChange: (open: boolean) => void}) {
  const queryClient = useQueryClient()
  const updateMutation = useMutation({
    mutationFn: (data: ReturnType<typeof rsvpListFromForm>) => updateRsvpList(list.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpList(list.id)})
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpLists()})
      toast.success('RSVP list updated')
      onOpenChange(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  // Opening keeps the saved date and times; only picking a different event refills them.
  const form = useAppForm({
    defaultValues: {
      mode: list.calendarEventUid ? 'calendar' : 'standalone',
      name: list.name,
      calendarEventUid: list.calendarEventUid ?? '',
      // In calendar mode this acts as the {{eventTitle}} override.
      eventTitleOverride: list.calendarEventUid ? list.standaloneTitle || '' : '',
      date: list.standaloneDate || '',
      time: list.standaloneTime || '',
      endTime: list.standaloneEndTime || '',
    } as RsvpListFormValues,
    validators: {onChange: rsvpListSchema},
    onSubmit: ({value}) => updateMutation.mutateAsync(rsvpListFromForm(value)).catch(() => {}),
  })

  const mode = useSelector(form.store, (s) => s.values.mode)
  const {data: calendarEvents} = useQuery({...rsvpQueries.calendarEvents(), enabled: mode === 'calendar'})

  // Synthesize an option for the currently-linked event so the picker shows it
  // even before the fetch resolves, or when the event is filtered out (past date,
  // recurring, or beyond the 180-day window).
  const eventOptions = (() => {
    const fmt = (ev: {startDate: string; allDay: boolean}) =>
      ev.allDay ? formatDate(ev.startDate) : formatDateTime(ev.startDate)
    const base = (calendarEvents || []).map((ev) => ({
      value: ev.eventUid,
      label: `${ev.title} — ${fmt(ev)}`,
    }))
    if (list.calendarEventUid && list.calendarEventTitle && !base.some((o) => o.value === list.calendarEventUid)) {
      // Linked event isn't in the fetch result; assume timed (allDay flag not available here).
      base.unshift({
        value: list.calendarEventUid,
        label: `${list.calendarEventTitle}${list.calendarEventStartDate ? ` — ${formatDateTime(list.calendarEventStartDate)}` : ''}`,
      })
    }
    return base
  })()

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <RsvpListFields
        form={form}
        calendarEvents={calendarEvents}
        eventOptions={eventOptions}
        nameFromEvent={false}
        extra={null}
      />
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton pendingLabel="Saving…">Save</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
