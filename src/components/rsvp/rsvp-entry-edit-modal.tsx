import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {useCollections} from '@/lib/collections'
import type {RsvpEntry} from '@/lib/rsvp-api'
import {toast} from 'sonner'
import {z} from 'zod'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  entry: RsvpEntry | null
  listId: number
}

export function RsvpEntryEditModal({open, onOpenChange, entry, listId}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Edit {entry ? `${entry.firstName ?? ''} ${entry.lastName ?? ''}`.trim() || 'entry' : 'entry'}
          </DialogTitle>
        </DialogHeader>
        {open && entry && <EditForm entry={entry} listId={listId} onOpenChange={onOpenChange} />}
      </DialogContent>
    </Dialog>
  )
}

const entrySchema = z.object({
  headcount: z.string().trim().regex(/^\d*$/, 'Enter a whole number, or leave it blank'),
  note: z.string(),
})

function EditForm({
  entry,
  listId,
  onOpenChange,
}: {
  entry: RsvpEntry
  listId: number
  onOpenChange: (open: boolean) => void
}) {
  const entries = useCollections().rsvpEntries(listId)

  const form = useAppForm({
    defaultValues: {headcount: entry.headcount?.toString() ?? '', note: entry.note ?? ''},
    validators: {onChange: entrySchema},
    // The row shows the change at once; the dialog closes once it is saved, and stays as typed if not.
    onSubmit: async ({value}) => {
      const tx = entries.update(entry.id, (draft) => {
        draft.headcount = value.headcount.trim() === '' ? null : Number(value.headcount)
        draft.note = value.note.trim() === '' ? null : value.note
      })
      await tx.when('settled').then(
        () => {
          toast.success('Entry updated')
          onOpenChange(false)
        },
        (err?: Error) => toast.error(err?.message ?? 'Update failed'),
      )
    },
  })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="space-y-3">
        <form.AppField name="headcount">
          {(field) => (
            <field.TextField label="Headcount" id="rsvp-headcount" inputMode="numeric" placeholder="e.g. 4" />
          )}
        </form.AppField>
        <form.AppField name="note">
          {(field) => <field.TextareaField label="Note" id="rsvp-note" placeholder="e.g. Bringing dessert" rows={3} />}
        </form.AppField>
      </div>
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton>Save</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
