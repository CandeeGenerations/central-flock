import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {PersonPicker} from '@/components/ui/person-picker'
import type {Household} from '@/lib/fill-america-api'
import {peopleQueries} from '@/lib/queries/people'
import {useQueryClient} from '@tanstack/react-query'
import {X} from 'lucide-react'
import {z} from 'zod'

export type HouseholdContact = Household['contacts'][number]

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name'),
  contacts: z.array(z.object({id: z.number(), name: z.string()})),
})

/**
 * Add / Edit a Household: its name and the Contacts who get its texts, any number of them. Mount
 * only while open: the form starts from `initial` each time.
 */
export function HouseholdDialog({
  initial,
  pending,
  onClose,
  onSave,
}: {
  initial: Household | null
  pending: boolean
  onClose: () => void
  onSave: (value: {name: string; contacts: HouseholdContact[]}) => void
}) {
  const qc = useQueryClient()
  const form = useAppForm({
    defaultValues: {name: initial?.name ?? '', contacts: initial?.contacts ?? []},
    validators: {onChange: schema},
    onSubmit: ({value}) => onSave({name: value.name.trim(), contacts: value.contacts}),
  })

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit Household' : 'Add Household'}</DialogTitle>
          <DialogDescription>
            Its contacts get its reminder texts. Headcount still comes from the roster.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit()
          }}
        >
          <form.AppField name="name">
            {(f) => <f.TextField id="fa-household-name" label="Name" placeholder="Newcombs" />}
          </form.AppField>
          <form.Field name="contacts">
            {(field) => {
              const contacts = field.state.value
              const add = async (id: number | null) => {
                if (id == null || contacts.some((c) => c.id === id)) return
                const p = await qc.fetchQuery(peopleQueries.detail(id))
                const name = [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Unknown'
                field.handleChange((list) => [...list, {id, name}].toSorted((a, b) => a.name.localeCompare(b.name)))
              }
              return (
                <div className="space-y-2">
                  <Label>Contacts</Label>
                  {contacts.length > 0 ? (
                    <ul className="divide-y rounded-2xl border">
                      {contacts.map((c) => (
                        <li key={c.id} className="flex items-center justify-between px-3 py-1.5 text-sm">
                          {c.name}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${c.name}`}
                            onClick={() => field.handleChange((list) => list.filter((x) => x.id !== c.id))}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground text-sm">
                      No contacts yet, so this household can&rsquo;t be texted.
                    </p>
                  )}
                  <PersonPicker
                    value={null}
                    onChange={(id) => void add(id)}
                    excludeIds={contacts.map((c) => c.id)}
                    placeholder="Add a contact..."
                  />
                </div>
              )
            }}
          </form.Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <form.AppForm>
              <form.SubmitButton disabled={pending}>Save</form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
