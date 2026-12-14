import {withForm} from '@/components/form/app-form'
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {localDateFromUTC, localTimeFromUTC} from '@/lib/date'
import type {RsvpCalendarEvent} from '@/lib/rsvp-api'
import {useSelector} from '@tanstack/react-form'
import {z} from 'zod'

export const rsvpListSchema = z
  .object({
    mode: z.enum(['calendar', 'standalone']),
    calendarEventUid: z.string(),
    eventTitleOverride: z.string(),
    date: z.string(),
    time: z.string(),
    endTime: z.string(),
    name: z.string().trim().min(1, 'Give the list a name'),
  })
  .superRefine((v, ctx) => {
    if (v.mode === 'calendar' && !v.calendarEventUid)
      ctx.addIssue({code: 'custom', message: 'Pick a calendar event', path: ['calendarEventUid']})
    if (v.mode === 'standalone' && !v.date) ctx.addIssue({code: 'custom', message: 'Pick a date', path: ['date']})
  })

export type RsvpListFormValues = z.input<typeof rsvpListSchema>

export const blankRsvpList: RsvpListFormValues = {
  mode: 'standalone',
  calendarEventUid: '',
  eventTitleOverride: '',
  date: '',
  time: '',
  endTime: '',
  name: '',
}

/** The list fields a create or update sends, from validated form values. */
export function rsvpListFromForm(v: RsvpListFormValues) {
  const calendar = v.mode === 'calendar'
  return {
    name: v.name.trim(),
    calendarEventUid: calendar && v.calendarEventUid ? v.calendarEventUid : null,
    // In calendar mode the title is the {{eventTitle}} override; standalone lists use their name.
    standaloneTitle: calendar ? v.eventTitleOverride.trim() || null : v.name.trim(),
    standaloneDate: v.date || null,
    standaloneTime: v.time || null,
    standaloneEndTime: v.endTime || null,
  }
}

/** A calendar event's date and times in the form's local `yyyy-mm-dd` / `HH:mm` strings. */
export function eventDateTimes(ev: RsvpCalendarEvent) {
  return {
    date: ev.allDay ? ev.startDate.slice(0, 10) : localDateFromUTC(ev.startDate),
    time: ev.allDay ? '' : localTimeFromUTC(ev.startDate),
    endTime: !ev.allDay && ev.endDate ? localTimeFromUTC(ev.endDate) : '',
  }
}

/**
 * The fields shared by New and Edit RSVP List. Picking a calendar event fills the date and times from
 * it (still editable), and, with `nameFromEvent`, the list name too until the name is typed in.
 */
export const RsvpListFields = withForm({
  defaultValues: blankRsvpList,
  validators: {onChange: rsvpListSchema},
  props: {
    calendarEvents: undefined as RsvpCalendarEvent[] | undefined,
    eventOptions: [] as {value: string; label: string}[],
    nameFromEvent: false,
    extra: null as React.ReactNode,
  },
  render: function Render({form, calendarEvents, eventOptions, nameFromEvent, extra}) {
    const mode = useSelector(form.store, (s) => s.values.mode)
    const override = mode === 'calendar' ? ' (override)' : ''

    const applyEvent = (uid: string) => {
      const ev = calendarEvents?.find((e) => e.eventUid === uid)
      if (!ev) return
      const times = eventDateTimes(ev)
      form.setFieldValue('date', times.date)
      form.setFieldValue('time', times.time)
      form.setFieldValue('endTime', times.endTime)
      if (nameFromEvent && !form.getFieldMeta('name')?.isDirty) {
        form.setFieldValue('name', ev.title, {dontUpdateMeta: true})
      }
    }

    return (
      <div className="space-y-4">
        <Tabs
          value={mode}
          onValueChange={(v) => {
            form.setFieldValue('mode', v as RsvpListFormValues['mode'])
            // The tab's fields mount after this change: check again once they have, so their errors show.
            requestAnimationFrame(() => void form.validate('change'))
          }}
        >
          <TabsList className="w-full">
            <TabsTrigger value="calendar" className="flex-1">
              Calendar event
            </TabsTrigger>
            <TabsTrigger value="standalone" className="flex-1">
              Standalone
            </TabsTrigger>
          </TabsList>
          <TabsContent value="calendar" className="space-y-3 mt-3">
            <form.AppField name="calendarEventUid" listeners={{onChange: ({value}) => applyEvent(value)}}>
              {(f) => (
                <f.SelectField
                  label="Event"
                  options={eventOptions}
                  placeholder="Pick a calendar event"
                  className="w-full"
                />
              )}
            </form.AppField>
            <form.AppField name="eventTitleOverride">
              {(f) => (
                <f.TextField
                  label="Event title (override, optional)"
                  placeholder="Leave blank to use the calendar event title"
                />
              )}
            </form.AppField>
          </TabsContent>
        </Tabs>

        <div className="space-y-2">
          <form.AppField name="date">{(f) => <f.DateField label={`Date${override}`} />}</form.AppField>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <form.AppField name="time">
              {(f) => <f.TextField label={`Start${override || ' (optional)'}`} type="time" className="max-w-[10rem]" />}
            </form.AppField>
            <form.AppField name="endTime">
              {(f) => <f.TextField label={`End${override || ' (optional)'}`} type="time" className="max-w-[10rem]" />}
            </form.AppField>
          </div>
        </div>

        <form.AppField name="name">
          {(f) => <f.TextField label="List name" placeholder="e.g. Extravaganza — Members" />}
        </form.AppField>
        {extra}
      </div>
    )
  },
})
