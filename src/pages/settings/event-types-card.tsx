import {useConfirm} from '@/components/confirm-dialog'
import {useAppForm} from '@/components/form/app-form'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {InlineSpinner} from '@/components/ui/spinner'
import {
  type EventType,
  type EventTypeInput,
  createEventType,
  deleteEventType,
  reorderEventTypes,
  updateEventType,
} from '@/lib/api'
import {calendarQueries} from '@/lib/queries/calendar'
import {queryKeys} from '@/lib/query-keys'
import {cn} from '@/lib/utils'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {ArrowDown, ArrowUp, Pencil, Plus, Trash2} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

// Settings → Calendar → Event Types: Central Flock's own labels for synced events, since one Mac
// calendar can hold everything. A type matches an event when one of its title words is a whole word of
// the event's title; on Upcoming Events any event's type can also be picked by hand.

const SWATCHES = [
  '#EF4444',
  '#F97316',
  '#F59E0B',
  '#10B981',
  '#14B8A6',
  '#3B82F6',
  '#6366F1',
  '#8B5CF6',
  '#EC4899',
  '#6B7280',
]

export function EventTypesCard() {
  const queryClient = useQueryClient()
  const {data: types, isLoading} = useQuery(calendarQueries.eventTypes())
  const [editing, setEditing] = useState<EventType | 'new' | null>(null)
  const {confirm, dialog: confirmDialog} = useConfirm()

  const invalidate = () => {
    queryClient.invalidateQueries({queryKey: queryKeys.eventTypes})
    queryClient.invalidateQueries({queryKey: queryKeys.calendarEvents()})
  }
  const onError = (err: unknown) => toast.error(err instanceof Error ? err.message : 'Something went wrong')

  const remove = useMutation({mutationFn: deleteEventType, onSuccess: invalidate, onError})
  const reorder = useMutation({mutationFn: reorderEventTypes, onSuccess: invalidate, onError})

  const move = (index: number, by: -1 | 1) => {
    if (!types) return
    const ids = types.map((t) => t.id)
    ;[ids[index], ids[index + by]] = [ids[index + by], ids[index]]
    reorder.mutate(ids)
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle>Event Types</CardTitle>
        <Button variant="outline" size="sm" onClick={() => setEditing('new')}>
          <Plus />
          Add type
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Colour and filter events on Upcoming Events. An event gets the first type whose title words appear in its
          title (&ldquo;out&rdquo; matches &ldquo;Angie - OUT&rdquo;, not &ldquo;Outreach&rdquo;). You can also pick an
          event&rsquo;s type by hand there.
        </p>
        {isLoading && <InlineSpinner label="Loading types…" className="p-0 text-sm" />}
        {types && types.length === 0 && <p className="text-sm text-muted-foreground">No event types yet.</p>}
        {types && types.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {types.map((t, i) => (
              <li key={t.id} className="flex items-center gap-3 px-3 py-2">
                <span className="size-3 shrink-0 rounded-full" style={{backgroundColor: t.color}} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{t.name}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {t.keywords.length === 0 ? (
                      <span className="text-xs text-muted-foreground">Picked by hand only</span>
                    ) : (
                      t.keywords.map((k) => (
                        <Badge key={k} variant="secondary" className="font-normal">
                          {k}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Move ${t.name} up`}
                  disabled={i === 0 || reorder.isPending}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Move ${t.name} down`}
                  disabled={i === types.length - 1 || reorder.isPending}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown />
                </Button>
                <Button variant="ghost" size="icon-xs" aria-label={`Edit ${t.name}`} onClick={() => setEditing(t)}>
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Delete ${t.name}`}
                  onClick={() =>
                    confirm({
                      title: `Delete “${t.name}”?`,
                      description: 'Events with this type fall back to their title words or no type.',
                      confirmLabel: 'Delete',
                      onConfirm: () => remove.mutate(t.id),
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'New event type' : 'Edit event type'}</DialogTitle>
          </DialogHeader>
          {editing !== null && (
            <EventTypeForm
              type={editing === 'new' ? null : editing}
              onDone={() => {
                invalidate()
                setEditing(null)
              }}
              onCancel={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </Card>
  )
}

const typeSchema = z.object({
  name: z.string().trim().min(1, 'Give the type a name'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  keywords: z.string(),
})

function EventTypeForm({type, onDone, onCancel}: {type: EventType | null; onDone: () => void; onCancel: () => void}) {
  const save = useMutation({
    mutationFn: (input: EventTypeInput) => (type ? updateEventType(type.id, input) : createEventType(input)),
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not save the type'),
  })

  const form = useAppForm({
    defaultValues: {
      name: type?.name ?? '',
      color: type?.color ?? SWATCHES[5],
      keywords: type?.keywords.join(', ') ?? '',
    },
    validators: {onChange: typeSchema},
    onSubmit: async ({value}) => {
      const keywords = value.keywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
      await save
        .mutateAsync({name: value.name.trim(), color: value.color, keywords})
        .then(onDone)
        .catch(() => {})
    },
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
          {(field) => <field.TextField label="Name" id="event-type-name" placeholder="e.g. Out" autoFocus />}
        </form.AppField>
        <form.Field name="color">
          {(field) => (
            <div className="space-y-2">
              <Label>Colour</Label>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
                {SWATCHES.map((c) => (
                  <Button
                    key={c}
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    role="radio"
                    aria-checked={field.state.value === c}
                    aria-label={c}
                    onClick={() => field.handleChange(c)}
                    className={cn(
                      'rounded-full p-0',
                      field.state.value === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-background',
                    )}
                  >
                    <span className="size-5 rounded-full" style={{backgroundColor: c}} />
                  </Button>
                ))}
              </div>
            </div>
          )}
        </form.Field>
        <form.AppField name="keywords">
          {(field) => (
            <field.TextField
              label="Title words"
              id="event-type-keywords"
              placeholder="e.g. out, away"
              description="Separate with commas. Leave empty to pick this type only by hand."
            />
          )}
        </form.AppField>
      </div>
      <DialogFooter className="mt-6">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton>{type ? 'Save' : 'Add type'}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
