import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {MultiSelect} from '@/components/ui/multi-select'
import {formatDate, formatDateTime} from '@/lib/date'
import {groupsQueries} from '@/lib/queries/groups'
import {rsvpQueries} from '@/lib/queries/rsvp'
import {queryKeys} from '@/lib/query-keys'
import {createRsvpList} from '@/lib/rsvp-api'
import {useSelector} from '@tanstack/react-form'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useNavigate} from '@tanstack/react-router'
import {useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'

import {
  RsvpListFields,
  type RsvpListFormValues,
  blankRsvpList,
  eventDateTimes,
  rsvpListFromForm,
  rsvpListSchema,
} from './rsvp-list-form'

interface Props {
  open: boolean
  /** May return a promise (a navigation it starts); the dialog waits for it before opening the new list. */
  onOpenChange: (open: boolean) => void | Promise<unknown>
  prefillGroupId?: number
  prefillCalendarEventUid?: string
  prefillName?: string
}

export function RsvpListCreateDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-3xl sm:max-h-[calc(100vh-1rem)]">
        <DialogHeader>
          <DialogTitle>New RSVP List</DialogTitle>
        </DialogHeader>
        {props.open && <CreateForm {...props} />}
      </DialogContent>
    </Dialog>
  )
}

/** The New RSVP List form, mounted with the dialog so it starts from the prefill each time. */
function CreateForm({onOpenChange, prefillGroupId, prefillCalendarEventUid, prefillName}: Props) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [groupIds, setGroupIds] = useState<string[]>(prefillGroupId ? [String(prefillGroupId)] : [])

  const form = useAppForm({
    defaultValues: {
      ...blankRsvpList,
      mode: prefillCalendarEventUid ? 'calendar' : 'standalone',
      // Link by the stable event_uid (prefill is already a uid).
      calendarEventUid: prefillCalendarEventUid ?? '',
      name: prefillName ?? '',
    } as RsvpListFormValues,
    validators: {onChange: rsvpListSchema},
    onSubmit: ({value}) =>
      createMutation
        .mutateAsync({...rsvpListFromForm(value), seedGroupIds: groupIds.map((g) => Number(g))})
        .catch(() => {}),
  })

  const mode = useSelector(form.store, (s) => s.values.mode)
  const {data: groups} = useQuery(groupsQueries.list())
  const {data: calendarEvents} = useQuery({...rsvpQueries.calendarEvents(), enabled: mode === 'calendar'})

  // A prefilled event fills the date, times and (unless prefilled too) the name once the events load.
  const prefillApplied = useRef(false)
  useEffect(() => {
    if (prefillApplied.current || !prefillCalendarEventUid || !calendarEvents) return
    prefillApplied.current = true
    const ev = calendarEvents.find((e) => e.eventUid === prefillCalendarEventUid)
    if (!ev) return
    const times = eventDateTimes(ev)
    form.setFieldValue('date', times.date, {dontUpdateMeta: true})
    form.setFieldValue('time', times.time, {dontUpdateMeta: true})
    form.setFieldValue('endTime', times.endTime, {dontUpdateMeta: true})
    if (!prefillName) form.setFieldValue('name', ev.title, {dontUpdateMeta: true})
  }, [calendarEvents, prefillCalendarEventUid, prefillName, form])

  const createMutation = useMutation({
    mutationFn: createRsvpList,
    onSuccess: async (list) => {
      queryClient.invalidateQueries({queryKey: queryKeys.rsvpLists()})
      toast.success('RSVP list created')
      // Wait for the caller's close to finish its own navigation (the RSVP list page replaces
      // ?new=1 away): TanStack Router merges a replace and a push made in the same tick, which
      // would leave ?new=1 as the Back entry and reopen this dialog.
      await onOpenChange(false)
      navigate({to: '/rsvp/$id', params: {id: String(list.id)}})
    },
    onError: (err: Error) => toast.error(err.message),
  })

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
        eventOptions={(calendarEvents || []).map((ev) => ({
          value: ev.eventUid,
          label: `${ev.title} — ${ev.allDay ? formatDate(ev.startDate) : formatDateTime(ev.startDate)}`,
        }))}
        nameFromEvent={!prefillName}
        extra={
          <div className="space-y-1">
            <Label>Seed from groups (optional)</Label>
            <MultiSelect
              value={groupIds}
              onValueChange={setGroupIds}
              options={(groups || []).map((g) => ({value: String(g.id), label: g.name}))}
              allLabel="All groups"
              placeholder="Pick groups to seed"
              className="w-full"
            />
          </div>
        }
      />
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton pendingLabel="Creating…">Create</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
